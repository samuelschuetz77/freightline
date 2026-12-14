using FreightLine.Data;
using FreightLine.Domain;
using FreightLine.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FreightLine.Api;

[ApiController]
[Route("api/contracts")]
public class ContractsController(
    AppDbContext db,
    AccessService access,
    IChangeNotifier notifier,
    TimeProvider time,
    DocumentStorage storage) : ControllerBase
{
    private DateTime Now => time.GetUtcNow().UtcDateTime;

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ContractDto>>> List(CancellationToken ct)
    {
        var uid = access.UserId;
        var contracts = await db.Contracts
            .AsNoTracking()
            .Include(c => c.Owner)
            .Include(c => c.Members)
            .Include(c => c.Loads).ThenInclude(l => l.Bids)
            .Where(c => c.OwnerId == uid || c.Members.Any(m => m.UserId == uid))
            .OrderBy(c => c.Name)
            .AsSplitQuery()
            .ToListAsync(ct);

        return contracts.Select(c => ToDto(c, uid)).ToList();
    }

    [HttpPost]
    public async Task<ActionResult<ContractDto>> Create(ContractRequest req, CancellationToken ct)
    {
        access.RequireShipper();
        var uid = access.UserId;

        var contract = Contract.Create(uid, ToDetails(req));
        contract.Owner = (await db.Users.FindAsync([uid], ct))!;
        db.Contracts.Add(contract);
        await db.SaveChangesAsync(ct);

        return Created($"/api/contracts/{contract.Id}", ToDto(contract, uid));
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<ContractDetailDto>> Get(int id, CancellationToken ct)
    {
        var (contract, viewer) = await access.GetContractAsync(id, ownerOnly: false, ct);
        return await DetailAsync(contract, viewer, ct);
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<ContractDetailDto>> Update(int id, ContractRequest req, CancellationToken ct)
    {
        var (contract, viewer) = await access.GetContractAsync(id, ownerOnly: true, ct);
        contract.Update(ToDetails(req));
        await db.SaveChangesAsync(ct);
        await notifier.ContractChangedAsync(contract.Id);
        return await DetailAsync(contract, viewer, ct);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var (contract, _) = await access.GetContractAsync(id, ownerOnly: true, ct);
        await db.Entry(contract).Collection(c => c.Loads).Query().Include(l => l.Documents).LoadAsync(ct);
        contract.EnsureDeletable();

        var files = contract.Loads.SelectMany(l => l.Documents).Select(d => d.StoredFileName).ToList();
        db.Contracts.Remove(contract);
        await db.SaveChangesAsync(ct);

        files.ForEach(storage.Delete);
        await notifier.ContractChangedAsync(id);
        return NoContent();
    }

    /// <summary>
    /// Adds a dispatcher to the contract by email. The lookup happens here on the server and only for the
    /// contract's shipper, so nobody can browse other users' email addresses.
    /// </summary>
    [HttpPost("{id:int}/members")]
    public async Task<ActionResult<MemberDto>> AddMember(int id, AddMemberRequest req, CancellationToken ct)
    {
        var (contract, _) = await access.GetContractAsync(id, ownerOnly: true, ct);

        var email = req.Email?.Trim() ?? "";
        if (email.Length == 0)
            throw DomainException.Validation("Enter the dispatcher's email address.", "email");

        var normalized = email.ToUpperInvariant();
        var user = await db.Users.FirstOrDefaultAsync(u => u.NormalizedEmail == normalized, ct);
        if (user is null || user.Role != UserRole.Dispatcher)
            throw DomainException.Validation("No dispatcher account uses that email.", "email");
        if (await db.ContractMembers.AnyAsync(m => m.ContractId == id && m.UserId == user.Id, ct))
            throw DomainException.Validation("That dispatcher is already on this contract.", "email");

        db.ContractMembers.Add(new ContractMember { ContractId = contract.Id, UserId = user.Id });
        await db.SaveChangesAsync(ct);

        await notifier.MembershipChangedAsync(user.Id);
        await notifier.ContractChangedAsync(contract.Id);
        return Created($"/api/contracts/{id}", new MemberDto(user.Id, user.Name, user.Email));
    }

    // ---- helpers ------------------------------------------------------------------------

    private static ContractDetails ToDetails(ContractRequest r) =>
        new(r.Name ?? "", r.Customer ?? "", r.Description ?? "", r.StartDate, r.EndDate);

    private ContractDto ToDto(Contract c, string uid)
    {
        var isOwner = c.OwnerId == uid;
        var stats = StatsCalculator.Compute(c.Loads, Now, uid, isOwner).ToDto();
        return new ContractDto(
            c.Id, c.Name, c.Customer, c.Description, c.StartDate, c.EndDate,
            c.Owner?.Name ?? "", isOwner, c.Members.Count, stats);
    }

    private async Task<ContractDetailDto> DetailAsync(Contract contract, Viewer viewer, CancellationToken ct)
    {
        await db.Entry(contract).Reference(c => c.Owner).LoadAsync(ct);
        await db.Entry(contract).Collection(c => c.Loads).Query().Include(l => l.Bids).LoadAsync(ct);
        var members = await db.ContractMembers
            .Where(m => m.ContractId == contract.Id)
            .Include(m => m.User)
            .OrderBy(m => m.User.Name)
            .ToListAsync(ct);
        contract.Members = members;

        return new ContractDetailDto(
            ToDto(contract, viewer.UserId),
            members.Select(m => new MemberDto(m.UserId, m.User.Name, viewer.IsContractOwner ? m.User.Email : null)).ToList());
    }
}
