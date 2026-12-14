namespace FreightLine.Domain;

/// <summary>The numbers shown on every contract and on the Dashboard. All of them are calculated from stored loads.</summary>
public record LoadStats(
    int Total,
    int Open,
    int Completed,
    int InProgress,
    int Overdue,
    int CompletionPercent,
    decimal BookedRevenue);

public static class StatsCalculator
{
    /// <summary>
    /// Total = every load. Completed = Delivered. In progress = Booked + In Transit.
    /// Overdue = past its deadline and not Delivered. Completion % = Completed / Total.
    /// Booked revenue = the amounts of accepted bids. The shipper sees every accepted bid; a dispatcher
    /// only sees the ones they won, so one carrier's prices never leak to another.
    /// Needs each load's <see cref="Load.Bids"/> loaded.
    /// </summary>
    public static LoadStats Compute(IReadOnlyCollection<Load> loads, DateTime now, string viewerId, bool viewerIsOwner)
    {
        var total = loads.Count;
        var completed = loads.Count(l => l.Status == LoadStatus.Delivered);
        var inProgress = loads.Count(l => l.Status is LoadStatus.Booked or LoadStatus.InTransit);
        var open = loads.Count(l => l.Status is LoadStatus.Posted or LoadStatus.Bidding);
        var overdue = loads.Count(l => l.IsOverdue(now));
        var percent = total == 0 ? 0 : (int)Math.Round(completed * 100.0 / total, MidpointRounding.AwayFromZero);

        var revenue = loads
            .Select(l => l.AcceptedBid)
            .Where(b => b is not null && (viewerIsOwner || b.DispatcherId == viewerId))
            .Sum(b => b!.Amount);

        return new LoadStats(total, open, completed, inProgress, overdue, percent, revenue);
    }

    /// <summary>Adds up per-contract stats for the Dashboard. The completion % is recalculated from the totals.</summary>
    public static LoadStats Combine(IEnumerable<LoadStats> parts)
    {
        var list = parts.ToList();
        var total = list.Sum(s => s.Total);
        var completed = list.Sum(s => s.Completed);
        var percent = total == 0 ? 0 : (int)Math.Round(completed * 100.0 / total, MidpointRounding.AwayFromZero);
        return new LoadStats(
            total,
            list.Sum(s => s.Open),
            completed,
            list.Sum(s => s.InProgress),
            list.Sum(s => s.Overdue),
            percent,
            list.Sum(s => s.BookedRevenue));
    }
}
