using FreightLine.Data;
using FreightLine.Domain;
using FreightLine.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FreightLine.Api;

[ApiController]
[Route("api")]
public class DashboardController(AppDbContext db, AccessService access, TimeProvider time) : ControllerBase
{
    /// <summary>The five stats across all of the user's contracts, plus every truck currently in transit.</summary>
    [HttpGet("dashboard")]
    public async Task<ActionResult<DashboardDto>> Get(CancellationToken ct)
    {
        var uid = access.UserId;
        var role = access.Role;
        var now = time.GetUtcNow().UtcDateTime;

        var contracts = await db.Contracts
            .AsNoTracking()
            .Include(c => c.Loads).ThenInclude(l => l.Bids).ThenInclude(b => b.Dispatcher)
            .Include(c => c.Loads).ThenInclude(l => l.Driver)
            .Where(c => c.OwnerId == uid || c.Members.Any(m => m.UserId == uid))
            .AsSplitQuery()
            .ToListAsync(ct);

        var perContract = contracts
            .Select(c => StatsCalculator.Compute(c.Loads, now, uid, c.OwnerId == uid))
            .ToList();

        var inTransit = contracts
            .SelectMany(c => c.Loads.Select(l => (Load: l, Contract: c)))
            .Where(x => x.Load.Status == LoadStatus.InTransit)
            .OrderBy(x => x.Load.TripEndsAt)
            .Select(x =>
            {
                x.Load.Contract = x.Contract;
                return x.Load.ToDto(new Viewer(uid, role, x.Contract.OwnerId == uid), now);
            })
            .ToList();

        return new DashboardDto(StatsCalculator.Combine(perContract).ToDto(), contracts.Count, inTransit, now);
    }

    [HttpGet("cities")]
    public ActionResult<IReadOnlyList<CityDto>> Cities() =>
        CityCatalog.All.Select(c => new CityDto(c.Name, c.State, c.Label, c.Lat, c.Lng)).ToList();
}
