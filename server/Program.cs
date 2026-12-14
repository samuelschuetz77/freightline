using System.Text.Json.Serialization;
using FreightLine.Api;
using FreightLine.Data;
using FreightLine.Domain;
using FreightLine.Hubs;
using FreightLine.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);
var services = builder.Services;

// ---- database: SQLite through Entity Framework Core ------------------------------------------
// The connection string is read when the context is first built (not here), so tests can point it elsewhere.
services.AddDbContext<AppDbContext>((sp, options) =>
    options.UseSqlite(sp.GetRequiredService<IConfiguration>().GetConnectionString("Default")));

// ---- authentication: ASP.NET Core Identity with a cookie session ------------------------------
services.AddIdentityCore<AppUser>(options =>
    {
        options.User.RequireUniqueEmail = true;
        options.Password.RequiredLength = 8;
        options.Password.RequireDigit = true;
        options.Password.RequireLowercase = false;
        options.Password.RequireUppercase = false;
        options.Password.RequireNonAlphanumeric = false;
        options.Lockout.MaxFailedAccessAttempts = 8;
        options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(5);
    })
    .AddEntityFrameworkStores<AppDbContext>()
    .AddSignInManager()
    .AddClaimsPrincipalFactory<AppClaimsPrincipalFactory>();

services.AddAuthentication(IdentityConstants.ApplicationScheme).AddIdentityCookies();
services.ConfigureApplicationCookie(options =>
{
    options.Cookie.Name = "freightline.auth";
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Lax;
    options.ExpireTimeSpan = TimeSpan.FromHours(8);
    options.SlidingExpiration = true;

    // This is an API, not a website: a signed-out request gets 401 JSON, not a redirect to a login page.
    options.Events.OnRedirectToLogin = ctx =>
    {
        ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
        return Task.CompletedTask;
    };
    options.Events.OnRedirectToAccessDenied = ctx =>
    {
        ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
        return Task.CompletedTask;
    };
});

// Secure by default: every endpoint needs a signed-in user unless it says [AllowAnonymous].
services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new Microsoft.AspNetCore.Authorization.AuthorizationPolicyBuilder()
        .RequireAuthenticatedUser()
        .Build());

// ---- API ------------------------------------------------------------------------------------------
services.AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()))
    .ConfigureApiBehaviorOptions(o =>
        o.InvalidModelStateResponseFactory = ctx =>
        {
            var problem = ApiExceptionHandler.FromModelState(ctx.ModelState);
            return new Microsoft.AspNetCore.Mvc.ObjectResult(problem)
            {
                StatusCode = problem.Status,
                ContentTypes = { "application/problem+json" },
            };
        });
services.AddExceptionHandler<ApiExceptionHandler>();
services.AddHttpContextAccessor();
services.AddSignalR();

// ---- app services -----------------------------------------------------------------------------------
services.AddSingleton(TimeProvider.System);
services.AddScoped<AccessService>();
services.AddScoped<DocumentStorage>();
services.AddScoped<IChangeNotifier, ChangeNotifier>();

// Hosted services start in this order: first the database is created and seeded, then trips start being checked.
services.AddHostedService<DatabaseInitializer>();
services.AddHostedService<TripCompletionService>();

var app = builder.Build();

app.UseExceptionHandler(_ => { }); // the registered IExceptionHandler writes the response
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapHub<FreightHub>("/hubs/freight");
app.MapGet("/api/health", () => Results.Ok(new { status = "ok" })).AllowAnonymous();

app.Run();

// Lets the integration tests start the app in memory.
public partial class Program;
