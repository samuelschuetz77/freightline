using System.Net.Mail;
using FreightLine.Domain;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;

namespace FreightLine.Api;

[ApiController]
[Route("api/auth")]
public class AuthController(UserManager<AppUser> users, SignInManager<AppUser> signIn) : ControllerBase
{
    [AllowAnonymous]
    [HttpPost("signup")]
    public async Task<ActionResult<UserDto>> Signup(SignupRequest req)
    {
        var name = req.Name?.Trim() ?? "";
        var email = req.Email?.Trim() ?? "";

        var errors = new Dictionary<string, string>();
        if (name.Length == 0) errors["name"] = "Enter your name.";
        else if (name.Length > 100) errors["name"] = "Keep your name under 100 characters.";
        if (!IsValidEmail(email)) errors["email"] = "Enter a valid email address.";
        if (string.IsNullOrEmpty(req.Password)) errors["password"] = "Enter a password.";
        if (!Enum.IsDefined(req.Role)) errors["role"] = "Choose shipper or dispatcher.";
        if (errors.Count > 0) throw DomainException.Validation(errors);

        var user = new AppUser { UserName = email, Email = email, Name = name, Role = req.Role };
        var result = await users.CreateAsync(user, req.Password!);
        if (!result.Succeeded)
        {
            foreach (var error in result.Errors)
            {
                var field = error.Code.Contains("Password") ? "password" : "email";
                errors[field] = field == "email" ? "An account with that email already exists." : error.Description;
            }
            throw DomainException.Validation(errors);
        }

        await signIn.SignInAsync(user, isPersistent: true);
        return Ok(user.ToDto());
    }

    [AllowAnonymous]
    [HttpPost("login")]
    public async Task<ActionResult<UserDto>> Login(LoginRequest req)
    {
        var errors = new Dictionary<string, string>();
        if (string.IsNullOrWhiteSpace(req.Email)) errors["email"] = "Enter your email.";
        if (string.IsNullOrEmpty(req.Password)) errors["password"] = "Enter your password.";
        if (errors.Count > 0) throw DomainException.Validation(errors);

        // The login box takes an email or a username (the seeded "test" account has a short username).
        var login = req.Email!.Trim();
        var user = await users.FindByEmailAsync(login) ?? await users.FindByNameAsync(login);
        if (user is null)
            throw DomainException.Unauthorized("Invalid email or password.");

        var result = await signIn.PasswordSignInAsync(user, req.Password!, isPersistent: true, lockoutOnFailure: true);
        if (result.IsLockedOut)
            throw DomainException.Unauthorized("Too many failed attempts. Try again in a few minutes.");
        if (!result.Succeeded)
            throw DomainException.Unauthorized("Invalid email or password.");

        return Ok(user.ToDto());
    }

    [HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        await signIn.SignOutAsync();
        return NoContent();
    }

    /// <summary>
    /// The frontend calls this on every page load to restore the session. It answers 204 (not 401) when nobody
    /// is signed in, because "not signed in yet" is a normal answer here, not an error. It reveals nothing.
    /// </summary>
    [AllowAnonymous]
    [HttpGet("me")]
    public async Task<ActionResult<UserDto>> Me()
    {
        if (User.Identity?.IsAuthenticated != true) return NoContent();

        var user = await users.GetUserAsync(User);
        if (user is null)
        {
            await signIn.SignOutAsync(); // the account was deleted while the cookie was still valid
            return NoContent();
        }
        return Ok(user.ToDto());
    }

    private static bool IsValidEmail(string email) =>
        email.Length <= 254 && MailAddress.TryCreate(email, out var parsed) && parsed.Address == email && email.Contains('.');
}
