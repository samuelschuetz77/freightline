using FreightLine.Domain;

namespace FreightLine.Api;

/// <summary>
/// Turns domain objects into JSON shapes. This is also where "who may see what" is applied:
/// a shipper sees every bid on their loads, a dispatcher sees only their own.
/// </summary>
public static class Mapper
{
    public static StatsDto ToDto(this LoadStats s) =>
        new(s.Total, s.Open, s.Completed, s.InProgress, s.Overdue, s.CompletionPercent, s.BookedRevenue);

    public static UserDto ToDto(this AppUser u) => new(u.Id, u.Name, u.Email ?? "", u.Role);

    public static BidDto ToDto(this Bid b) =>
        new(b.Id, b.LoadId, b.DispatcherId, b.Dispatcher?.Name ?? "", b.Amount, b.Note, b.Status, b.PlacedAt);

    public static DriverDto ToDto(this Driver d, string? currentLoadTitle = null) =>
        new(d.Id, d.Name, d.TruckNumber, d.TrailerType, d.IsOnTrip, currentLoadTitle);

    /// <summary>Needs Contract, Driver, and Bids (with Dispatcher) loaded.</summary>
    public static LoadDto ToDto(this Load l, Viewer viewer, DateTime now)
    {
        var mine = l.Bids.FirstOrDefault(b => b.DispatcherId == viewer.UserId);
        var accepted = l.AcceptedBid;
        var seesAccepted = accepted is not null && (viewer.IsContractOwner || accepted.DispatcherId == viewer.UserId);
        var move = l.DescribeNextMove(viewer);

        // The cheapest standing offer. Only the contract's shipper sees it: a dispatcher never learns what a
        // rival bid (rule 8), so for them it stays null.
        var isOpen = l.Status is LoadStatus.Posted or LoadStatus.Bidding;
        decimal? lowestBid = viewer.IsContractOwner && isOpen && l.Bids.Count > 0 ? l.Bids.Min(b => b.Amount) : null;

        return new LoadDto(
            l.Id,
            l.ContractId,
            l.Contract?.Name ?? "",
            l.Title,
            l.Description,
            l.Commodity,
            l.OriginCity,
            l.OriginState,
            l.DestinationCity,
            l.DestinationState,
            l.OriginLat,
            l.OriginLng,
            l.DestinationLat,
            l.DestinationLng,
            l.PickupAt,
            l.DueAt,
            l.WeightLbs,
            l.PostedRate,
            l.Priority,
            l.Status,
            l.DistanceMiles,
            TripEstimate.Minutes(l.DistanceMiles),
            l.Driver is null ? null : new DriverRefDto(l.Driver.Id, l.Driver.Name, l.Driver.TruckNumber),
            seesAccepted ? accepted!.Amount : null,
            viewer.IsContractOwner ? l.Bids.Count : (mine is null ? 0 : 1),
            lowestBid,
            mine?.ToDto(),
            l.TripStartedAt,
            l.TripDurationSeconds,
            l.DeliveredAt,
            l.IsOverdue(now),
            l.Progress(now),
            l.ElapsedSeconds(now),
            l.MilesLeft(now),
            l.TripEndsAt,
            move is null ? null : new MoveOptionDto(move.Status, move.Enabled, move.Reason),
            viewer.IsContractOwner && l.Status is LoadStatus.Posted or LoadStatus.Bidding,
            viewer.IsContractOwner && l.Status != LoadStatus.InTransit,
            accepted?.DispatcherId == viewer.UserId,
            l.Version);
    }

    /// <summary>The bids this viewer is allowed to see, lowest first.</summary>
    public static IReadOnlyList<BidDto> VisibleBids(this Load l, Viewer viewer) =>
        l.Bids
            .Where(b => viewer.IsContractOwner || b.DispatcherId == viewer.UserId)
            .OrderBy(b => b.Amount)
            .ThenBy(b => b.PlacedAt)
            .Select(b => b.ToDto())
            .ToList();

    public static DocumentDto ToDto(this LoadDocument d, Viewer viewer) =>
        new(d.Id, d.LoadId, d.Type, d.FileName, d.SizeBytes, d.UploadedBy?.Name ?? "", d.UploadedAt,
            viewer.IsContractOwner || d.UploadedById == viewer.UserId);
}
