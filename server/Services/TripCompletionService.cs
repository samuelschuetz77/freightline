using FreightLine.Data;
using FreightLine.Domain;
using Microsoft.EntityFrameworkCore;

namespace FreightLine.Services;

/// <summary>
/// Finishes trips whose time is up: marks the load Delivered, frees the driver, and tells the browsers.
/// It runs inside the server, so it works even when nobody has the page open.
/// </summary>
public class TripCompletionService(
    IServiceScopeFactory scopes,
    TimeProvider time,
    ILogger<TripCompletionService> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromSeconds(2);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(Interval);
        try
        {
            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                try
                {
                    await FinishDueTripsAsync(stoppingToken);
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    logger.LogError(ex, "Checking for finished trips failed. It will try again.");
                }
            }
        }
        catch (OperationCanceledException)
        {
            // Normal shutdown.
        }
    }

    private async Task FinishDueTripsAsync(CancellationToken ct)
    {
        // A BackgroundService lives forever but a DbContext must not, so each tick gets its own scope.
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var notifier = scope.ServiceProvider.GetRequiredService<IChangeNotifier>();
        var now = time.GetUtcNow().UtcDateTime;

        var inTransit = await db.Loads
            .Include(l => l.Driver)
            .Where(l => l.Status == LoadStatus.InTransit)
            .ToListAsync(ct);

        foreach (var load in inTransit.Where(l => l.TripEndsAt <= now))
        {
            try
            {
                load.FinishTrip(now);
                await db.SaveChangesAsync(ct);
                await notifier.LoadChangedAsync(load.ContractId, load.Id);
                logger.LogInformation("Load {LoadId} was delivered.", load.Id);
            }
            catch (DbUpdateConcurrencyException)
            {
                // Someone changed the load at the same moment. Forget our copy and look again on the next tick.
                db.ChangeTracker.Clear();
                break;
            }
        }
    }
}
