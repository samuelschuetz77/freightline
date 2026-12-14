using FreightLine.Data;
using FreightLine.Domain;
using FreightLine.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FreightLine.Api;

/// <summary>A dispatcher's drivers and trucks. Drivers are records the dispatcher manages, not logins.</summary>
[ApiController]
[Route("api/drivers")]
public class FleetController(AppDbContext db, AccessService access, IChangeNotifier notifier) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<DriverDto>>> List(CancellationToken ct)
    {
        access.RequireDispatcher();
        var uid = access.UserId;

        var drivers = await db.Drivers.AsNoTracking()
            .Where(d => d.DispatcherId == uid)
            .OrderBy(d => d.Name)
            .ToListAsync(ct);

        var loadIds = drivers.Where(d => d.CurrentLoadId is not null).Select(d => d.CurrentLoadId!.Value).ToList();
        var titles = await db.Loads.AsNoTracking()
            .Where(l => loadIds.Contains(l.Id))
            .ToDictionaryAsync(l => l.Id, l => l.Title, ct);

        return drivers.Select(d => d.ToDto(d.CurrentLoadId is { } id && titles.TryGetValue(id, out var t) ? t : null)).ToList();
    }

    [HttpPost]
    public async Task<ActionResult<DriverDto>> Create(DriverRequest req, CancellationToken ct)
    {
        access.RequireDispatcher();
        var uid = access.UserId;

        var driver = Driver.Create(uid, req.Name ?? "", req.TruckNumber ?? "", req.TrailerType ?? "");
        await EnsureTruckNumberFreeAsync(uid, driver.TruckNumber, exceptId: null, ct);

        db.Drivers.Add(driver);
        await db.SaveChangesAsync(ct);
        return Created($"/api/drivers/{driver.Id}", driver.ToDto());
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<DriverDto>> Update(int id, DriverRequest req, CancellationToken ct)
    {
        var driver = await GetOwnAsync(id, ct);
        driver.Update(req.Name ?? "", req.TruckNumber ?? "", req.TrailerType ?? "");
        await EnsureTruckNumberFreeAsync(driver.DispatcherId, driver.TruckNumber, exceptId: id, ct);

        await db.SaveChangesAsync(ct);
        return driver.ToDto();
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var driver = await GetOwnAsync(id, ct);
        if (driver.IsOnTrip)
            throw DomainException.Conflict($"{driver.Name} is on a trip right now and can't be removed until it ends.");

        // A booked load that was waiting on this driver goes back to "needs a driver".
        var loads = await db.Loads.Include(l => l.Driver).Where(l => l.DriverId == id).ToListAsync(ct);
        var released = loads.Where(l => l.ReleaseDriver()).ToList();

        db.Drivers.Remove(driver);
        await db.SaveChangesAsync(ct);

        foreach (var load in released)
            await notifier.LoadChangedAsync(load.ContractId, load.Id);
        return NoContent();
    }

    private async Task<Driver> GetOwnAsync(int id, CancellationToken ct)
    {
        access.RequireDispatcher();
        var uid = access.UserId;
        return await db.Drivers.FirstOrDefaultAsync(d => d.Id == id && d.DispatcherId == uid, ct)
            ?? throw DomainException.NotFound("That driver does not exist.");
    }

    private async Task EnsureTruckNumberFreeAsync(string dispatcherId, string truckNumber, int? exceptId, CancellationToken ct)
    {
        var taken = await db.Drivers.AnyAsync(
            d => d.DispatcherId == dispatcherId && d.TruckNumber == truckNumber && d.Id != exceptId, ct);
        if (taken)
            throw DomainException.Validation("You already have a truck with that number.", "truckNumber");
    }
}
