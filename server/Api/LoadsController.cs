using FreightLine.Data;
using FreightLine.Domain;
using FreightLine.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FreightLine.Api;

[ApiController]
[Route("api")]
public class LoadsController(
    AppDbContext db,
    AccessService access,
    IChangeNotifier notifier,
    TimeProvider time,
    DocumentStorage storage) : ControllerBase
{
    private DateTime Now => time.GetUtcNow().UtcDateTime;

    // ---- reading ------------------------------------------------------------------------

    [HttpGet("contracts/{contractId:int}/loads")]
    public async Task<ActionResult<IReadOnlyList<LoadDto>>> ListForContract(int contractId, CancellationToken ct)
    {
        var (_, viewer) = await access.GetContractAsync(contractId, ownerOnly: false, ct);
        var loads = await access.LoadsWithDetail()
            .AsNoTracking()
            .Where(l => l.ContractId == contractId)
            .AsSplitQuery()
            .ToListAsync(ct);

        var now = Now;
        return loads.OrderBy(l => l.DueAt).Select(l => l.ToDto(viewer, now)).ToList();
    }

    /// <summary>The dispatcher's Load Board: open loads (Posted or Bidding) in contracts they belong to.</summary>
    [HttpGet("loads/open")]
    public async Task<ActionResult<IReadOnlyList<LoadDto>>> ListOpen([FromQuery] string? q, CancellationToken ct)
    {
        access.RequireDispatcher();
        var uid = access.UserId;

        var loads = await access.LoadsWithDetail()
            .AsNoTracking()
            .Where(l => (l.Status == LoadStatus.Posted || l.Status == LoadStatus.Bidding)
                        && l.Contract.Members.Any(m => m.UserId == uid))
            .AsSplitQuery()
            .ToListAsync(ct);

        var term = q?.Trim();
        if (!string.IsNullOrEmpty(term))
        {
            loads = loads.Where(l =>
                Contains(l.Title, term) || Contains(l.Commodity, term) ||
                Contains(l.OriginCity, term) || Contains(l.DestinationCity, term) ||
                Contains(l.OriginState, term) || Contains(l.DestinationState, term) ||
                Contains(l.Contract.Name, term)).ToList();
        }

        var now = Now;
        var viewer = new Viewer(uid, UserRole.Dispatcher, IsContractOwner: false);
        return loads.OrderBy(l => l.DueAt).Select(l => l.ToDto(viewer, now)).ToList();
    }

    [HttpGet("loads/{id:int}")]
    public async Task<ActionResult<LoadDetailDto>> Get(int id, CancellationToken ct)
    {
        var (load, viewer) = await access.GetLoadAsync(id, ownerOnly: false, ct);
        return DetailOf(load, viewer);
    }

    // ---- posting, editing, deleting (the contract's shipper) -----------------------------

    [HttpPost("contracts/{contractId:int}/loads")]
    public async Task<ActionResult<LoadDto>> Post(int contractId, LoadRequest req, CancellationToken ct)
    {
        var (contract, viewer) = await access.GetContractAsync(contractId, ownerOnly: true, ct);

        var load = Load.Post(contract.Id, viewer.UserId, ToDetails(req), Now);
        load.Contract = contract;
        db.Loads.Add(load);
        await db.SaveChangesAsync(ct);

        await notifier.LoadChangedAsync(contract.Id, load.Id);
        return Created($"/api/loads/{load.Id}", load.ToDto(viewer, Now));
    }

    [HttpPut("loads/{id:int}")]
    public async Task<ActionResult<LoadDto>> Edit(int id, LoadRequest req, CancellationToken ct)
    {
        var (load, viewer) = await access.GetLoadAsync(id, ownerOnly: true, ct);
        load.Edit(ToDetails(req));
        await db.SaveChangesAsync(ct);

        await notifier.LoadChangedAsync(load.ContractId, load.Id);
        return load.ToDto(viewer, Now);
    }

    [HttpDelete("loads/{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var (load, _) = await access.GetLoadAsync(id, ownerOnly: true, ct);
        load.EnsureDeletable();

        var files = load.Documents.Select(d => d.StoredFileName).ToList();
        db.Loads.Remove(load);
        await db.SaveChangesAsync(ct);

        files.ForEach(storage.Delete);
        await notifier.LoadChangedAsync(load.ContractId, id);
        return NoContent();
    }

    // ---- status changes ------------------------------------------------------------------

    /// <summary>The Move to menu. The domain decides whether the move is legal.</summary>
    [HttpPost("loads/{id:int}/move")]
    public async Task<ActionResult<LoadDto>> Move(int id, MoveRequest req, CancellationToken ct)
    {
        var (load, viewer) = await access.GetLoadAsync(id, ownerOnly: false, ct);
        load.MoveTo(req.To, viewer, Now, TripEstimate.Seconds(load.DistanceMiles));
        await db.SaveChangesAsync(ct);

        await notifier.LoadChangedAsync(load.ContractId, load.Id);
        return load.ToDto(viewer, Now);
    }

    // ---- bidding ---------------------------------------------------------------------------

    [HttpPost("loads/{id:int}/bids")]
    public async Task<ActionResult<BidDto>> PlaceBid(int id, BidRequest req, CancellationToken ct)
    {
        access.RequireDispatcher();
        var (load, viewer) = await access.GetLoadAsync(id, ownerOnly: false, ct);

        var bid = load.PlaceBid(viewer.UserId, req.Amount, req.Note, Now);
        await db.SaveChangesAsync(ct);
        bid.Dispatcher ??= (await db.Users.FindAsync([viewer.UserId], ct))!;

        await notifier.LoadChangedAsync(load.ContractId, load.Id);
        return Ok(bid.ToDto());
    }

    [HttpPost("loads/{id:int}/bids/{bidId:int}/accept")]
    public async Task<ActionResult<LoadDto>> AcceptBid(int id, int bidId, CancellationToken ct)
    {
        var (load, viewer) = await access.GetLoadAsync(id, ownerOnly: true, ct);
        load.AcceptBid(bidId);
        await db.SaveChangesAsync(ct);

        await notifier.LoadChangedAsync(load.ContractId, load.Id);
        return load.ToDto(viewer, Now);
    }

    // ---- driver and trip (the winning dispatcher) -------------------------------------------

    [HttpPut("loads/{id:int}/driver")]
    public async Task<ActionResult<LoadDto>> AssignDriver(int id, AssignDriverRequest req, CancellationToken ct)
    {
        access.RequireDispatcher();
        var (load, viewer) = await access.GetLoadAsync(id, ownerOnly: false, ct);

        var uid = viewer.UserId;
        var driver = await db.Drivers.FirstOrDefaultAsync(d => d.Id == req.DriverId && d.DispatcherId == uid, ct)
            ?? throw DomainException.Forbidden("You can only assign your own drivers.");

        load.AssignDriver(driver, uid);
        await db.SaveChangesAsync(ct);

        await notifier.LoadChangedAsync(load.ContractId, load.Id);
        return load.ToDto(viewer, Now);
    }

    [HttpPost("loads/{id:int}/start")]
    public async Task<ActionResult<LoadDto>> StartTrip(
        int id, [FromBody(EmptyBodyBehavior = Microsoft.AspNetCore.Mvc.ModelBinding.EmptyBodyBehavior.Allow)] StartTripRequest? req, CancellationToken ct)
    {
        access.RequireDispatcher();
        var (load, viewer) = await access.GetLoadAsync(id, ownerOnly: false, ct);

        load.StartTrip(viewer.UserId, Now, TripEstimate.SecondsFor(load.DistanceMiles, req?.EstimatedMinutes));
        await db.SaveChangesAsync(ct);

        await notifier.LoadChangedAsync(load.ContractId, load.Id);
        return load.ToDto(viewer, Now);
    }

    // ---- helpers ------------------------------------------------------------------------

    private LoadDetailDto DetailOf(Load load, Viewer viewer)
    {
        var now = Now;
        var documents = load.Documents
            .OrderByDescending(d => d.UploadedAt)
            .Select(d => d.ToDto(viewer))
            .ToList();
        return new LoadDetailDto(load.ToDto(viewer, now), load.VisibleBids(viewer), documents, now);
    }

    private static LoadDetails ToDetails(LoadRequest r) =>
        new(r.Title ?? "", r.Description ?? "", r.Commodity ?? "",
            r.OriginCity ?? "", r.OriginState ?? "", r.DestinationCity ?? "", r.DestinationState ?? "",
            r.PickupAt, r.DueAt, r.WeightLbs, r.PostedRate, r.Priority);

    private static bool Contains(string haystack, string needle) =>
        haystack.Contains(needle, StringComparison.OrdinalIgnoreCase);
}
