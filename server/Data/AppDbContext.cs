using FreightLine.Domain;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace FreightLine.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : IdentityDbContext<AppUser>(options)
{
    public DbSet<Contract> Contracts => Set<Contract>();
    public DbSet<ContractMember> ContractMembers => Set<ContractMember>();
    public DbSet<Driver> Drivers => Set<Driver>();
    public DbSet<Load> Loads => Set<Load>();
    public DbSet<Bid> Bids => Set<Bid>();
    public DbSet<LoadDocument> LoadDocuments => Set<LoadDocument>();

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        // SQLite hands DateTimes back with Kind=Unspecified, which the JSON serializer writes without a "Z",
        // and a browser then reads as local time. Marking everything as UTC on the way out fixes that.
        configurationBuilder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
        configurationBuilder.Properties<DateTime?>().HaveConversion<NullableUtcDateTimeConverter>();
    }

    protected override void OnModelCreating(ModelBuilder b)
    {
        base.OnModelCreating(b);

        b.Entity<AppUser>(e =>
        {
            e.Property(u => u.Name).HasMaxLength(100);
            e.Property(u => u.Role).HasConversion<string>().HasMaxLength(20);
        });

        b.Entity<Contract>(e =>
        {
            e.Property(c => c.Name).HasMaxLength(100);
            e.Property(c => c.Customer).HasMaxLength(100);
            e.Property(c => c.Description).HasMaxLength(500);
            e.HasOne(c => c.Owner).WithMany().HasForeignKey(c => c.OwnerId).OnDelete(DeleteBehavior.Restrict);
            e.HasMany(c => c.Members).WithOne(m => m.Contract).HasForeignKey(m => m.ContractId).OnDelete(DeleteBehavior.Cascade);
            e.HasMany(c => c.Loads).WithOne(l => l.Contract).HasForeignKey(l => l.ContractId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<ContractMember>(e =>
        {
            e.HasKey(m => new { m.ContractId, m.UserId });
            e.HasOne(m => m.User).WithMany().HasForeignKey(m => m.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<Driver>(e =>
        {
            e.Property(d => d.Name).HasMaxLength(80);
            e.Property(d => d.TruckNumber).HasMaxLength(20);
            e.Property(d => d.TrailerType).HasMaxLength(20);
            e.HasOne(d => d.Dispatcher).WithMany().HasForeignKey(d => d.DispatcherId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(d => new { d.DispatcherId, d.TruckNumber }).IsUnique();
        });

        b.Entity<Load>(e =>
        {
            e.Property(l => l.Title).HasMaxLength(120);
            e.Property(l => l.Description).HasMaxLength(1000);
            e.Property(l => l.Commodity).HasMaxLength(80);
            e.Property(l => l.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(l => l.Priority).HasConversion<string>().HasMaxLength(20);
            e.Property(l => l.Version).IsConcurrencyToken();
            e.HasOne(l => l.Driver).WithMany().HasForeignKey(l => l.DriverId).OnDelete(DeleteBehavior.SetNull);
            e.HasMany(l => l.Bids).WithOne(x => x.Load).HasForeignKey(x => x.LoadId).OnDelete(DeleteBehavior.Cascade);
            e.HasMany(l => l.Documents).WithOne(d => d.Load).HasForeignKey(d => d.LoadId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(l => l.ContractId);

            // Backstop for rule 4 ("a driver can be on one trip at a time"): the database itself refuses
            // a second In Transit load for the same driver, even if two requests race.
            e.HasIndex(l => l.DriverId).IsUnique().HasFilter("\"Status\" = 'InTransit'");
        });

        b.Entity<Bid>(e =>
        {
            e.Property(x => x.Amount).HasPrecision(12, 2);
            e.Property(x => x.Note).HasMaxLength(200);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.HasOne(x => x.Dispatcher).WithMany().HasForeignKey(x => x.DispatcherId).OnDelete(DeleteBehavior.Restrict);

            // One bid per dispatcher per load, and at most one Accepted bid per load (rule 2).
            e.HasIndex(x => new { x.LoadId, x.DispatcherId }).IsUnique();
            e.HasIndex(x => x.LoadId).IsUnique().HasFilter("\"Status\" = 'Accepted'").HasDatabaseName("IX_Bids_OneAcceptedPerLoad");
        });

        b.Entity<LoadDocument>(e =>
        {
            e.Property(d => d.FileName).HasMaxLength(200);
            e.Property(d => d.StoredFileName).HasMaxLength(80);
            e.Property(d => d.Type).HasConversion<string>().HasMaxLength(30);
            e.HasOne(d => d.UploadedBy).WithMany().HasForeignKey(d => d.UploadedById).OnDelete(DeleteBehavior.Restrict);
        });
    }

    private sealed class UtcDateTimeConverter() : ValueConverter<DateTime, DateTime>(
        v => v.Kind == DateTimeKind.Local ? v.ToUniversalTime() : v,
        v => DateTime.SpecifyKind(v, DateTimeKind.Utc));

    private sealed class NullableUtcDateTimeConverter() : ValueConverter<DateTime?, DateTime?>(
        v => v.HasValue && v.Value.Kind == DateTimeKind.Local ? v.Value.ToUniversalTime() : v,
        v => v.HasValue ? DateTime.SpecifyKind(v.Value, DateTimeKind.Utc) : v);
}
