using FreightLine.Hubs;
using Microsoft.AspNetCore.SignalR;

namespace FreightLine.Services;

/// <summary>Tells connected browsers that data changed. Called after a change has been saved, never before.</summary>
public interface IChangeNotifier
{
    Task LoadChangedAsync(int contractId, int loadId);
    Task ContractChangedAsync(int contractId);
    Task MembershipChangedAsync(string userId);
}

public class ChangeNotifier(IHubContext<FreightHub> hub, ILogger<ChangeNotifier> logger) : IChangeNotifier
{
    public Task LoadChangedAsync(int contractId, int loadId) =>
        SendAsync(FreightHub.ContractGroup(contractId), new ChangeEvent("load", contractId, loadId));

    public Task ContractChangedAsync(int contractId) =>
        SendAsync(FreightHub.ContractGroup(contractId), new ChangeEvent("contract", contractId, null));

    public Task MembershipChangedAsync(string userId) =>
        SendAsync(FreightHub.UserGroup(userId), new ChangeEvent("membership", null, null));

    private async Task SendAsync(string group, ChangeEvent change)
    {
        try
        {
            await hub.Clients.Group(group).SendAsync("changed", change);
        }
        catch (Exception ex)
        {
            // A failed push must never fail the request that already saved its data.
            logger.LogWarning(ex, "Could not push {Kind} change to {Group}", change.Kind, group);
        }
    }
}
