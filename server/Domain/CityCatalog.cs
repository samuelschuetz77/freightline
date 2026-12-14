namespace FreightLine.Domain;

public sealed record City(string Name, string State, double Lat, double Lng)
{
    public string Label => $"{Name}, {State}";
}

/// <summary>
/// A built-in list of freight hubs. Loads pick their origin and destination from this list,
/// which gives every load real coordinates for distance and tracking without calling an outside geocoder.
/// </summary>
public static class CityCatalog
{
    public static IReadOnlyList<City> All { get; } = new List<City>
    {
        new("Albuquerque", "NM", 35.0844, -106.6504),
        new("Atlanta", "GA", 33.7490, -84.3880),
        new("Austin", "TX", 30.2672, -97.7431),
        new("Billings", "MT", 45.7833, -108.5007),
        new("Boise", "ID", 43.6150, -116.2023),
        new("Boston", "MA", 42.3601, -71.0589),
        new("Buffalo", "NY", 42.8864, -78.8784),
        new("Charlotte", "NC", 35.2271, -80.8431),
        new("Chicago", "IL", 41.8781, -87.6298),
        new("Cincinnati", "OH", 39.1031, -84.5120),
        new("Cleveland", "OH", 41.4993, -81.6944),
        new("Columbus", "OH", 39.9612, -82.9988),
        new("Dallas", "TX", 32.7767, -96.7970),
        new("Denver", "CO", 39.7392, -104.9903),
        new("Des Moines", "IA", 41.5868, -93.6250),
        new("Detroit", "MI", 42.3314, -83.0458),
        new("El Paso", "TX", 31.7619, -106.4850),
        new("Fargo", "ND", 46.8772, -96.7898),
        new("Houston", "TX", 29.7604, -95.3698),
        new("Indianapolis", "IN", 39.7684, -86.1581),
        new("Jacksonville", "FL", 30.3322, -81.6557),
        new("Kansas City", "MO", 39.0997, -94.5786),
        new("Las Vegas", "NV", 36.1699, -115.1398),
        new("Little Rock", "AR", 34.7465, -92.2896),
        new("Los Angeles", "CA", 34.0522, -118.2437),
        new("Louisville", "KY", 38.2527, -85.7585),
        new("Memphis", "TN", 35.1495, -90.0490),
        new("Miami", "FL", 25.7617, -80.1918),
        new("Milwaukee", "WI", 43.0389, -87.9065),
        new("Minneapolis", "MN", 44.9778, -93.2650),
        new("Nashville", "TN", 36.1627, -86.7816),
        new("New Orleans", "LA", 29.9511, -90.0715),
        new("New York", "NY", 40.7128, -74.0060),
        new("Newark", "NJ", 40.7357, -74.1724),
        new("Oklahoma City", "OK", 35.4676, -97.5164),
        new("Omaha", "NE", 41.2565, -95.9345),
        new("Orlando", "FL", 28.5383, -81.3792),
        new("Philadelphia", "PA", 39.9526, -75.1652),
        new("Phoenix", "AZ", 33.4484, -112.0740),
        new("Pittsburgh", "PA", 40.4406, -79.9959),
        new("Portland", "OR", 45.5152, -122.6784),
        new("Reno", "NV", 39.5296, -119.8138),
        new("Sacramento", "CA", 38.5816, -121.4944),
        new("Salt Lake City", "UT", 40.7608, -111.8910),
        new("San Antonio", "TX", 29.4241, -98.4936),
        new("San Diego", "CA", 32.7157, -117.1611),
        new("San Francisco", "CA", 37.7749, -122.4194),
        new("Seattle", "WA", 47.6062, -122.3321),
        new("Spokane", "WA", 47.6588, -117.4260),
        new("St. Louis", "MO", 38.6270, -90.1994),
        new("Tampa", "FL", 27.9506, -82.4572),
        new("Tucson", "AZ", 32.2226, -110.9747),
        new("Tulsa", "OK", 36.1540, -95.9928),
        new("Wichita", "KS", 37.6872, -97.3301),

        // Sanpete County, Utah, and the Utah towns around it: local gravel and aggregate hauls run between these.
        new("Centerfield", "UT", 39.1230, -111.8138),
        new("Ephraim", "UT", 39.3594, -111.5855),
        new("Fairview", "UT", 39.6275, -111.4366),
        new("Fountain Green", "UT", 39.6291, -111.6383),
        new("Gunnison", "UT", 39.1550, -111.8182),
        new("Manti", "UT", 39.2689, -111.6363),
        new("Mayfield", "UT", 39.1078, -111.7127),
        new("Moroni", "UT", 39.5272, -111.5888),
        new("Mt. Pleasant", "UT", 39.5469, -111.4546),
        new("Nephi", "UT", 39.7105, -111.8363),
        new("Price", "UT", 39.5994, -110.8107),
        new("Provo", "UT", 40.2338, -111.6585),
        new("Richfield", "UT", 38.7725, -112.0841),
        new("Spring City", "UT", 39.4802, -111.4960),
        new("Sterling", "UT", 39.1972, -111.6872),
    }.OrderBy(c => c.Name, StringComparer.OrdinalIgnoreCase).ToList();

    public static City? Find(string? name, string? state) =>
        All.FirstOrDefault(c =>
            string.Equals(c.Name, name?.Trim(), StringComparison.OrdinalIgnoreCase) &&
            string.Equals(c.State, state?.Trim(), StringComparison.OrdinalIgnoreCase));

    /// <summary>Straight-line miles between two cities, padded by 18% to approximate road distance.</summary>
    public static int RoadMiles(City a, City b)
    {
        const double earthRadiusMiles = 3958.8;
        const double roadFactor = 1.18;
        static double Rad(double deg) => deg * Math.PI / 180.0;

        var dLat = Rad(b.Lat - a.Lat);
        var dLng = Rad(b.Lng - a.Lng);
        var h = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
                Math.Cos(Rad(a.Lat)) * Math.Cos(Rad(b.Lat)) * Math.Sin(dLng / 2) * Math.Sin(dLng / 2);
        var miles = 2 * earthRadiusMiles * Math.Asin(Math.Sqrt(h)) * roadFactor;
        return Math.Max(1, (int)Math.Round(miles));
    }
}
