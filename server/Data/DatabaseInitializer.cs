using FreightLine.Domain;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace FreightLine.Data;

/// <summary>
/// Runs at startup, before the server accepts requests: applies the EF Core migrations to create the
/// SQLite file and tables, then loads demo data once if the database has no users yet.
/// </summary>
public class DatabaseInitializer(
    IServiceScopeFactory scopes,
    IConfiguration config,
    TimeProvider time,
    ILogger<DatabaseInitializer> logger) : IHostedService
{
    public async Task StartAsync(CancellationToken ct)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Database.MigrateAsync(ct);

        if (!config.GetValue("Seed:DemoData", true)) return;
        if (await db.Users.AnyAsync(ct)) return;

        var users = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
        await DemoSeeder.SeedAsync(db, users, time.GetUtcNow().UtcDateTime);
        logger.LogInformation("Loaded demo data. Demo accounts are listed in the README.");
    }

    public Task StopAsync(CancellationToken ct) => Task.CompletedTask;
}
