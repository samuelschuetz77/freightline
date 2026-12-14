using FreightLine.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace FreightLine.Hubs;

/// <summary>What the browsers are told. It carries no private data: it only says "something changed, reload it".</summary>
public record ChangeEvent(string Kind, int? ContractId, int? LoadId);

/// <summary>
/// The live connection (SignalR, which runs on WebSockets). The server decides which contract groups
/// a connection joins from the signed-in user's memberships, so the browser can never ask to listen to a
/// contract it does not belong to. The events say a load changed, and each browser then refetches the data
/// through the REST API, where the normal permission checks apply.
/// </summary>
[Authorize]
public class FreightHub(AppDbContext db) : Hub
{
    private const string GroupsKey = "contract-groups";

    public static string ContractGroup(int contractId) => $"contract-{contractId}";
    public static string UserGroup(string userId) => $"user-{userId}";

    public override async Task OnConnectedAsync()
    {
        await Groups.AddToGroupAsync(Context.ConnectionId, UserGroup(Context.UserIdentifier!));
        await SyncGroupsAsync();
        await base.OnConnectedAsync();
    }

    /// <summary>Called by the browser after it hears its memberships changed (for example, a shipper added it to a contract).</summary>
    public Task RefreshGroups() => SyncGroupsAsync();

    private async Task SyncGroupsAsync()
    {
        var userId = Context.UserIdentifier!;
        var wanted = (await db.Contracts
                .Where(c => c.OwnerId == userId || c.Members.Any(m => m.UserId == userId))
                .Select(c => c.Id)
                .ToListAsync(Context.ConnectionAborted))
            .ToHashSet();

        var current = Context.Items.TryGetValue(GroupsKey, out var existing) && existing is HashSet<int> set
            ? set
            : new HashSet<int>();

        foreach (var id in wanted.Except(current))
            await Groups.AddToGroupAsync(Context.ConnectionId, ContractGroup(id));
        foreach (var id in current.Except(wanted))
            await Groups.RemoveFromGroupAsync(Context.ConnectionId, ContractGroup(id));

        Context.Items[GroupsKey] = wanted;
    }
}
