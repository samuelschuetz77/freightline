using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FreightLine.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;

namespace FreightLine.Tests;

/// <summary>Starts the real app in memory with its own throwaway SQLite file, seeded with the demo data.</summary>
public class FreightLineFactory : WebApplicationFactory<Program>
{
    private readonly string _dir = Path.Combine(Path.GetTempPath(), "freightline-tests-" + Guid.NewGuid().ToString("N"));

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        Directory.CreateDirectory(_dir);
        builder.UseSetting("ConnectionStrings:Default", $"Data Source={Path.Combine(_dir, "test.db")}");
        builder.UseSetting("Storage:UploadsPath", Path.Combine(_dir, "uploads"));
        builder.UseSetting("Seed:DemoData", "true");
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        SqliteConnection.ClearAllPools();
        try { Directory.Delete(_dir, recursive: true); } catch (IOException) { /* a temp folder left behind is harmless */ }
    }
}

public class ApiTests(FreightLineFactory factory) : IClassFixture<FreightLineFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    /// <summary>A browser: its own cookie jar, signed in as one demo account.</summary>
    private async Task<HttpClient> SignedIn(string email, string password)
    {
        var client = factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/login", new { email, password });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return client;
    }

    private Task<HttpClient> Shipper() => SignedIn(DemoSeeder.ShipperEmail, "Shipper123!");
    private Task<HttpClient> Dispatcher() => SignedIn(DemoSeeder.DispatcherEmail, "Dispatcher123!");
    private Task<HttpClient> Outsider() => SignedIn(DemoSeeder.OutsiderEmail, "Outsider123!");

    private static async Task<JsonElement> ReadJson(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone();

    private static async Task<int> AcmeContractId(HttpClient shipper)
    {
        var contracts = await ReadJson(await shipper.GetAsync("/api/contracts"));
        return contracts.EnumerateArray().First(c => c.GetProperty("name").GetString()!.StartsWith("Acme")).GetProperty("id").GetInt32();
    }

    private static object NewLoadBody(string due = "2026-12-22T15:00:00Z") => new
    {
        title = "Test load", description = "", commodity = "Widgets",
        originCity = "Denver", originState = "CO", destinationCity = "Omaha", destinationState = "NE",
        pickupAt = "2026-12-20T15:00:00Z", dueAt = due, weightLbs = 12000, postedRate = 1500, priority = "Standard",
    };

    [Fact]
    public async Task A_signed_out_request_gets_401_not_a_redirect()
    {
        var client = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/contracts")).StatusCode);
        // "Who am I?" is a normal question for a signed-out visitor: 204, not an error.
        Assert.Equal(HttpStatusCode.NoContent, (await client.GetAsync("/api/auth/me")).StatusCode);
    }

    [Fact]
    public async Task The_quick_test_account_logs_in_by_username()
    {
        var client = await SignedIn(DemoSeeder.TestUserName, DemoSeeder.TestPassword);
        var me = await ReadJson(await client.GetAsync("/api/auth/me"));
        Assert.Equal("Dispatcher", me.GetProperty("role").GetString());

        var contracts = await ReadJson(await client.GetAsync("/api/contracts"));
        Assert.Equal(3, contracts.GetArrayLength()); // Acme, Harbor, and the Sanpete gravel contract
    }

    [Fact]
    public async Task A_wrong_password_is_refused()
    {
        var client = factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/login", new { email = DemoSeeder.ShipperEmail, password = "nope" });
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task An_outsider_gets_403_and_no_data_for_a_contract_that_is_not_theirs()
    {
        var shipper = await Shipper();
        var id = await AcmeContractId(shipper);
        var outsider = await Outsider();

        Assert.Equal(HttpStatusCode.Forbidden, (await outsider.GetAsync($"/api/contracts/{id}")).StatusCode);
        var loads = await outsider.GetAsync($"/api/contracts/{id}/loads");
        Assert.Equal(HttpStatusCode.Forbidden, loads.StatusCode);
        Assert.DoesNotContain("Frozen", await loads.Content.ReadAsStringAsync());

        var mine = await ReadJson(await outsider.GetAsync("/api/contracts"));
        Assert.Equal(0, mine.GetArrayLength());
    }

    [Fact]
    public async Task A_dispatcher_cannot_post_loads_and_a_shipper_cannot_bid()
    {
        var shipper = await Shipper();
        var id = await AcmeContractId(shipper);
        var dispatcher = await Dispatcher();

        Assert.Equal(HttpStatusCode.Forbidden, (await dispatcher.PostAsJsonAsync($"/api/contracts/{id}/loads", NewLoadBody())).StatusCode);

        var load = await ReadJson(await shipper.PostAsJsonAsync($"/api/contracts/{id}/loads", NewLoadBody()));
        var loadId = load.GetProperty("id").GetInt32();
        Assert.Equal(HttpStatusCode.Forbidden, (await shipper.PostAsJsonAsync($"/api/loads/{loadId}/bids", new { amount = 100 })).StatusCode);
    }

    [Fact]
    public async Task A_deadline_before_pickup_is_refused_with_an_error_on_that_field()
    {
        var shipper = await Shipper();
        var id = await AcmeContractId(shipper);

        var response = await shipper.PostAsJsonAsync($"/api/contracts/{id}/loads", NewLoadBody(due: "2026-12-19T15:00:00Z"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadJson(response);
        Assert.True(problem.GetProperty("errors").TryGetProperty("dueAt", out _));
    }

    [Fact]
    public async Task Posting_bidding_and_accepting_follows_the_rules_end_to_end()
    {
        var shipper = await Shipper();
        var id = await AcmeContractId(shipper);
        var dispatcher = await Dispatcher();
        var rival = await SignedIn(DemoSeeder.Dispatcher2Email, "Dispatcher123!");

        var load = await ReadJson(await shipper.PostAsJsonAsync($"/api/contracts/{id}/loads", NewLoadBody()));
        var loadId = load.GetProperty("id").GetInt32();
        Assert.Equal("Posted", load.GetProperty("status").GetString());

        // A Posted load can't jump to Delivered.
        Assert.Equal(HttpStatusCode.Conflict, (await shipper.PostAsJsonAsync($"/api/loads/{loadId}/move", new { to = "Delivered" })).StatusCode);

        Assert.Equal(HttpStatusCode.BadRequest, (await dispatcher.PostAsJsonAsync($"/api/loads/{loadId}/bids", new { amount = 0 })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await dispatcher.PostAsJsonAsync($"/api/loads/{loadId}/bids", new { amount = 1850 })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await rival.PostAsJsonAsync($"/api/loads/{loadId}/bids", new { amount = 1700 })).StatusCode);

        var asShipper = await ReadJson(await shipper.GetAsync($"/api/loads/{loadId}"));
        Assert.Equal("Bidding", asShipper.GetProperty("load").GetProperty("status").GetString());
        Assert.Equal(2, asShipper.GetProperty("bids").GetArrayLength());

        // A dispatcher only ever sees their own bid.
        var asDispatcher = await ReadJson(await dispatcher.GetAsync($"/api/loads/{loadId}"));
        Assert.Equal(1, asDispatcher.GetProperty("bids").GetArrayLength());

        var bidId = asShipper.GetProperty("bids").EnumerateArray()
            .First(b => b.GetProperty("amount").GetDecimal() == 1850).GetProperty("id").GetInt32();
        Assert.Equal(HttpStatusCode.Forbidden, (await dispatcher.PostAsync($"/api/loads/{loadId}/bids/{bidId}/accept", null)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await shipper.PostAsync($"/api/loads/{loadId}/bids/{bidId}/accept", null)).StatusCode);

        var booked = await ReadJson(await shipper.GetAsync($"/api/loads/{loadId}"));
        Assert.Equal("Booked", booked.GetProperty("load").GetProperty("status").GetString());
        var statuses = booked.GetProperty("bids").EnumerateArray().Select(b => b.GetProperty("status").GetString()).OrderBy(s => s).ToArray();
        Assert.Equal(new[] { "Accepted", "Rejected" }, statuses);

        // The losing dispatcher can't assign a driver or start the trip.
        var rivalDrivers = await ReadJson(await rival.GetAsync("/api/drivers"));
        var rivalDriverId = rivalDrivers[0].GetProperty("id").GetInt32();
        Assert.Equal(HttpStatusCode.Forbidden, (await rival.PutAsJsonAsync($"/api/loads/{loadId}/driver", new { driverId = rivalDriverId })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await rival.PostAsync($"/api/loads/{loadId}/start", null)).StatusCode);

        // The winner can't start without a driver.
        Assert.Equal(HttpStatusCode.Conflict, (await dispatcher.PostAsync($"/api/loads/{loadId}/start", null)).StatusCode);
    }

    [Fact]
    public async Task A_cheaper_bid_shows_as_the_lowest_bid_to_the_shipper_only()
    {
        var shipper = await Shipper();
        var id = await AcmeContractId(shipper);
        var dispatcher = await Dispatcher();
        var rival = await SignedIn(DemoSeeder.Dispatcher2Email, "Dispatcher123!");

        var load = await ReadJson(await shipper.PostAsJsonAsync($"/api/contracts/{id}/loads", NewLoadBody()));
        var loadId = load.GetProperty("id").GetInt32();
        await dispatcher.PostAsJsonAsync($"/api/loads/{loadId}/bids", new { amount = 1850 });
        await rival.PostAsJsonAsync($"/api/loads/{loadId}/bids", new { amount = 1900 });

        async Task<JsonElement> Card(HttpClient who) =>
            (await ReadJson(await who.GetAsync($"/api/contracts/{id}/loads"))).EnumerateArray()
                .First(l => l.GetProperty("id").GetInt32() == loadId);

        Assert.Equal(1850m, (await Card(shipper)).GetProperty("lowestBid").GetDecimal());

        // The first dispatcher undercuts the rival: the shipper's lowest bid drops right away.
        await dispatcher.PostAsJsonAsync($"/api/loads/{loadId}/bids", new { amount = 1700 });
        Assert.Equal(1700m, (await Card(shipper)).GetProperty("lowestBid").GetDecimal());

        // A dispatcher never learns what anyone else bid.
        Assert.Equal(JsonValueKind.Null, (await Card(rival)).GetProperty("lowestBid").ValueKind);
        Assert.Equal(JsonValueKind.Null, (await Card(dispatcher)).GetProperty("lowestBid").ValueKind);
    }

    [Fact]
    public async Task Moving_a_bidding_load_to_Booked_accepts_the_lowest_bid_for_the_shipper_only()
    {
        var shipper = await Shipper();
        var id = await AcmeContractId(shipper);
        var dispatcher = await Dispatcher();
        var rival = await SignedIn(DemoSeeder.Dispatcher2Email, "Dispatcher123!");

        var load = await ReadJson(await shipper.PostAsJsonAsync($"/api/contracts/{id}/loads", NewLoadBody()));
        var loadId = load.GetProperty("id").GetInt32();
        await dispatcher.PostAsJsonAsync($"/api/loads/{loadId}/bids", new { amount = 1850 });
        await rival.PostAsJsonAsync($"/api/loads/{loadId}/bids", new { amount = 1700 });

        // A dispatcher can't book it, and the load stays in Bidding.
        Assert.Equal(HttpStatusCode.Conflict, (await dispatcher.PostAsJsonAsync($"/api/loads/{loadId}/move", new { to = "Booked" })).StatusCode);

        var moved = await shipper.PostAsJsonAsync($"/api/loads/{loadId}/move", new { to = "Booked" });
        Assert.Equal(HttpStatusCode.OK, moved.StatusCode);
        Assert.Equal("Booked", (await ReadJson(moved)).GetProperty("status").GetString());

        var detail = await ReadJson(await shipper.GetAsync($"/api/loads/{loadId}"));
        var accepted = detail.GetProperty("bids").EnumerateArray().Single(b => b.GetProperty("status").GetString() == "Accepted");
        Assert.Equal(1700m, accepted.GetProperty("amount").GetDecimal());
    }

    [Fact]
    public async Task Start_trip_runs_for_the_minutes_the_dispatcher_sets_and_refuses_nonsense()
    {
        var shipper = await Shipper();
        var id = await AcmeContractId(shipper);
        var dispatcher = await Dispatcher();

        var load = await ReadJson(await shipper.PostAsJsonAsync($"/api/contracts/{id}/loads", NewLoadBody()));
        var loadId = load.GetProperty("id").GetInt32();
        Assert.True(load.GetProperty("estimatedTripMinutes").GetInt32() > 0);
        await dispatcher.PostAsJsonAsync($"/api/loads/{loadId}/bids", new { amount = 1850 });
        var bidId = (await ReadJson(await shipper.GetAsync($"/api/loads/{loadId}"))).GetProperty("bids")[0].GetProperty("id").GetInt32();
        await shipper.PostAsync($"/api/loads/{loadId}/bids/{bidId}/accept", null);

        var drivers = await ReadJson(await dispatcher.GetAsync("/api/drivers"));
        var free = drivers.EnumerateArray().First(d => !d.GetProperty("isOnTrip").GetBoolean()).GetProperty("id").GetInt32();
        await dispatcher.PutAsJsonAsync($"/api/loads/{loadId}/driver", new { driverId = free });

        Assert.Equal(HttpStatusCode.BadRequest, (await dispatcher.PostAsJsonAsync($"/api/loads/{loadId}/start", new { estimatedMinutes = 0 })).StatusCode);

        var started = await dispatcher.PostAsJsonAsync($"/api/loads/{loadId}/start", new { estimatedMinutes = 10 });
        Assert.Equal(HttpStatusCode.OK, started.StatusCode);
        var body = await ReadJson(started);
        Assert.Equal("InTransit", body.GetProperty("status").GetString());
        Assert.Equal(600, body.GetProperty("tripDurationSeconds").GetInt32());
    }

    [Fact]
    public async Task The_city_list_includes_Sanpete_towns_with_coordinates()
    {
        var client = await Shipper();
        var cities = await ReadJson(await client.GetAsync("/api/cities"));
        var manti = cities.EnumerateArray().First(c => c.GetProperty("name").GetString() == "Manti");
        Assert.Equal("UT", manti.GetProperty("state").GetString());
        Assert.InRange(manti.GetProperty("lat").GetDouble(), 39.2, 39.3);
    }

    [Fact]
    public async Task Documents_over_5_MB_or_of_the_wrong_type_are_rejected_with_a_message()
    {
        var shipper = await Shipper();
        var id = await AcmeContractId(shipper);
        var loads = await ReadJson(await shipper.GetAsync($"/api/contracts/{id}/loads"));
        var loadId = loads[0].GetProperty("id").GetInt32();

        static MultipartFormDataContent Form(string name, byte[] bytes)
        {
            var form = new MultipartFormDataContent { { new StringContent("BillOfLading"), "type" } };
            form.Add(new ByteArrayContent(bytes), "file", name);
            return form;
        }

        var tooBig = await shipper.PostAsync($"/api/loads/{loadId}/documents", Form("big.pdf", [.. "%PDF-"u8.ToArray(), .. new byte[6 * 1024 * 1024]]));
        Assert.Equal(HttpStatusCode.BadRequest, tooBig.StatusCode);
        Assert.Contains("5 MB", await tooBig.Content.ReadAsStringAsync());

        var wrongType = await shipper.PostAsync($"/api/loads/{loadId}/documents", Form("run.exe", "MZ"u8.ToArray()));
        Assert.Equal(HttpStatusCode.BadRequest, wrongType.StatusCode);

        var ok = await shipper.PostAsync($"/api/loads/{loadId}/documents", Form("bol.pdf", [.. "%PDF-1.4"u8.ToArray(), .. new byte[1024]]));
        Assert.Equal(HttpStatusCode.Created, ok.StatusCode);
    }
}
