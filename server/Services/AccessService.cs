using System.Security.Claims;
using FreightLine.Data;
using FreightLine.Domain;
using Microsoft.EntityFrameworkCore;

namespace FreightLine.Services;

public record ContractAccess(Contract Contract, Viewer Viewer);
public record LoadAccess(Load Load, Viewer Viewer);

/// <summary>
/// The one access check every endpoint goes through: "signed in, right role, belongs to this contract".
/// Controllers ask this service for a contract or a load; if the user may not see it, the service
/// throws and no data is ever read into the response.
/// </summary>
public class AccessService(AppDbContext db, IHttpContextAccessor http)
{
    private ClaimsPrincipal Principal => http.HttpContext?.User ?? new ClaimsPrincipal();

    public string UserId =>
        Principal.FindFirstValue(ClaimTypes.NameIdentifier)
        ?? throw DomainException.Unauthorized("Sign in to continue.");

    public UserRole Role =>
        Enum.TryParse<UserRole>(Principal.FindFirstValue(ClaimTypes.Role), out var role)
            ? role
            : throw DomainException.Unauthorized("Sign in to continue.");

    public void RequireShipper()
    {
        if (Role != UserRole.Shipper) throw DomainException.Forbidden("Only shippers can do that.");
    }

    public void RequireDispatcher()
    {
        if (Role != UserRole.Dispatcher) throw DomainException.Forbidden("Only dispatchers can do that.");
    }

    /// <summary>Finds a contract the user owns or belongs to. 404 if it does not exist, 403 if it is not theirs.</summary>
    public async Task<ContractAccess> GetContractAsync(int contractId, bool ownerOnly, CancellationToken ct)
    {
        var contract = await db.Contracts.FirstOrDefaultAsync(c => c.Id == contractId, ct)
            ?? throw DomainException.NotFound("That contract does not exist.");
        return await CheckAsync(contract, ownerOnly, ct);
    }

    /// <summary>Finds a load, with its bids, driver and contract loaded, if the user may see its contract.</summary>
    public async Task<LoadAccess> GetLoadAsync(int loadId, bool ownerOnly, CancellationToken ct)
    {
        var load = await LoadsWithDetail()
            .Include(l => l.Documents).ThenInclude(d => d.UploadedBy)
            .AsSplitQuery()
            .FirstOrDefaultAsync(l => l.Id == loadId, ct)
            ?? throw DomainException.NotFound("That load does not exist.");

        var access = await CheckAsync(load.Contract, ownerOnly, ct);
        return new LoadAccess(load, access.Viewer);
    }

    public IQueryable<Load> LoadsWithDetail() =>
        db.Loads
            .Include(l => l.Contract)
            .Include(l => l.Driver)
            .Include(l => l.Bids).ThenInclude(b => b.Dispatcher);

    /// <summary>Ids of every contract the signed-in user owns or belongs to.</summary>
    public Task<List<int>> MyContractIdsAsync(CancellationToken ct)
    {
        var uid = UserId;
        return db.Contracts
            .Where(c => c.OwnerId == uid || c.Members.Any(m => m.UserId == uid))
            .Select(c => c.Id)
            .ToListAsync(ct);
    }

    private async Task<ContractAccess> CheckAsync(Contract contract, bool ownerOnly, CancellationToken ct)
    {
        var uid = UserId;
        var isOwner = contract.OwnerId == uid;
        var isMember = isOwner || await db.ContractMembers.AnyAsync(m => m.ContractId == contract.Id && m.UserId == uid, ct);

        if (!isMember)
            throw DomainException.Forbidden("No access. You are not on this contract.");
        if (ownerOnly && !isOwner)
            throw DomainException.Forbidden("Only the contract's shipper can do that.");

        return new ContractAccess(contract, new Viewer(uid, Role, isOwner));
    }
}
