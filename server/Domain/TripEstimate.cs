namespace FreightLine.Domain;

/// <summary>
/// How long a trip takes. Drive time only (loading and dumping do not count), in real time: the distance
/// divided by an average truck speed. A dispatcher can override the minutes when starting a trip.
/// </summary>
public static class TripEstimate
{
    public const int MinMinutes = 1;
    public const int MaxMinutes = 7 * 24 * 60;

    private const double LocalMph = 50;     // trips up to 150 road miles: rural highways and town streets
    private const double LongHaulMph = 55;  // longer trips: mostly interstate
    private const int LocalLimitMiles = 150;

    /// <summary>The estimate, in seconds, for a trip of this many road miles. About 10 minutes for Manti to Ephraim.</summary>
    public static int Seconds(int miles)
    {
        var mph = miles <= LocalLimitMiles ? LocalMph : LongHaulMph;
        return Math.Max(60, (int)Math.Round(miles / mph * 3600));
    }

    /// <summary>The estimate in whole minutes, rounded up, for showing in the Start Trip step.</summary>
    public static int Minutes(int miles) => Math.Max(MinMinutes, (int)Math.Ceiling(Seconds(miles) / 60.0));

    /// <summary>The seconds to run a trip for: the dispatcher's own minutes if they gave some, otherwise the estimate.</summary>
    public static int SecondsFor(int distanceMiles, int? overrideMinutes)
    {
        if (overrideMinutes is null) return Seconds(distanceMiles);
        if (overrideMinutes is < MinMinutes or > MaxMinutes)
            throw DomainException.Validation($"Enter between {MinMinutes} minute and {MaxMinutes:N0} minutes (7 days).", "estimatedMinutes");
        return overrideMinutes.Value * 60;
    }
}
