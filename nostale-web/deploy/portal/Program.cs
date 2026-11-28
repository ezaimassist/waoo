// Portale del server privato: registrazione account (stesso formato di NosCore) e accesso al gioco.
// Al login chiede alla WebApi di NosCore un codice monouso e rimanda al client ClientLab con ?auth=<codice>.
using System.Collections.Concurrent;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);
var cfg = builder.Configuration;
string Conf(string key, string fallback) => cfg[key] ?? Environment.GetEnvironmentVariable(key) ?? fallback;
// Stessa password dei server NosCore (DB_PASSWORD, generata da setup-vps.ps1); "password" solo per sviluppo locale.
var db = Conf("PORTAL_DB", "Host=localhost;Port=5432;Database=noscore;Username=postgres;Password=" + Conf("DB_PASSWORD", "password"));
var webApi = Conf("PORTAL_WEBAPI", "http://127.0.0.1:7001").TrimEnd('/');
var gameUrl = Conf("PORTAL_GAME_URL", "https://gioca.pokegrounds.it/");
// Dietro Caddy: l'IP vero del giocatore arriva in X-Forwarded-For (fidato solo se la richiesta viene dal proxy locale).
builder.Services.Configure<Microsoft.AspNetCore.Builder.ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = Microsoft.AspNetCore.HttpOverrides.ForwardedHeaders.XForwardedFor | Microsoft.AspNetCore.HttpOverrides.ForwardedHeaders.XForwardedProto;
    o.KnownProxies.Add(System.Net.IPAddress.Loopback);
});
var app = builder.Build();
app.UseForwardedHeaders();
var http = new HttpClient { Timeout = TimeSpan.FromSeconds(10) };
var attempts = new ConcurrentDictionary<string, (int Count, DateTime Since)>();

// Limite semplice per IP: 10 richieste al minuto su registrazione e login.
bool Limited(HttpContext ctx)
{
    var ip = ctx.Connection.RemoteIpAddress?.ToString() ?? "?";
    var now = DateTime.UtcNow;
    var e = attempts.AddOrUpdate(ip, _ => (1, now), (_, v) => now - v.Since > TimeSpan.FromMinutes(1) ? (1, now) : (v.Count + 1, v.Since));
    return e.Count > 10;
}
static string Sha512(string s) => Convert.ToHexString(SHA512.HashData(Encoding.UTF8.GetBytes(s))).ToLowerInvariant();
var nameRule = new Regex("^[A-Za-z0-9]{4,12}$");

app.UseDefaultFiles();
app.UseStaticFiles();

app.MapPost("/api/register", async (HttpContext ctx, Credentials c) =>
{
    if (Limited(ctx)) return Results.Json(new { error = "Troppi tentativi, riprova tra un minuto." }, statusCode: 429);
    if (!nameRule.IsMatch(c.Name ?? "")) return Results.BadRequest(new { error = "Nome account: 4-12 lettere o numeri." });
    if ((c.Password ?? "").Length is < 6 or > 64) return Results.BadRequest(new { error = "Password: da 6 a 64 caratteri." });
    await using var conn = new NpgsqlConnection(db);
    try { await conn.OpenAsync(); }
    catch (NpgsqlException) { return Results.Json(new { error = "Database non raggiungibile, riprova tra poco." }, statusCode: 503); }
    await using var tx = await conn.BeginTransactionAsync();
    // Lock per assegnare l'id in modo sicuro (NosCore non usa una sequenza per Account).
    await new NpgsqlCommand("LOCK TABLE \"Account\" IN EXCLUSIVE MODE", conn, tx).ExecuteNonQueryAsync();
    var exists = new NpgsqlCommand("SELECT 1 FROM \"Account\" WHERE lower(\"Name\") = lower(@n)", conn, tx);
    exists.Parameters.AddWithValue("n", c.Name!);
    if (await exists.ExecuteScalarAsync() is not null) return Results.Conflict(new { error = "Nome account già in uso." });
    var insert = new NpgsqlCommand(
        "INSERT INTO \"Account\" (\"AccountId\",\"Authority\",\"Email\",\"Name\",\"Password\",\"RegistrationIp\",\"Language\",\"BankMoney\",\"ItemShopMoney\") " +
        "VALUES ((SELECT COALESCE(MAX(\"AccountId\"),0)+1 FROM \"Account\"), 0, @e, @n, @p, @ip, 0, 0, 0)", conn, tx);
    insert.Parameters.AddWithValue("e", (object?)c.Email ?? DBNull.Value);
    insert.Parameters.AddWithValue("n", c.Name!);
    insert.Parameters.AddWithValue("p", Sha512(c.Password!));
    insert.Parameters.AddWithValue("ip", ctx.Connection.RemoteIpAddress?.ToString() ?? "");
    await insert.ExecuteNonQueryAsync();
    await tx.CommitAsync();
    return Results.Ok(new { ok = true });
});

app.MapPost("/api/play", async (HttpContext ctx, Credentials c) =>
{
    if (Limited(ctx)) return Results.Json(new { error = "Troppi tentativi, riprova tra un minuto." }, statusCode: 429);
    // Stesso flusso del launcher: sessione (account + password) -> token -> codice monouso.
    HttpResponseMessage s;
    try { s = await http.PostAsJsonAsync($"{webApi}/api/v1/auth/thin/sessions", new { identity = c.Name, password = c.Password, gfLang = "en", locale = "en-GB" }); }
    catch (HttpRequestException) { return Results.Json(new { error = "Server di gioco non raggiungibile, riprova tra poco." }, statusCode: 503); }
    catch (TaskCanceledException) { return Results.Json(new { error = "Server di gioco non raggiungibile, riprova tra poco." }, statusCode: 503); }
    if (!s.IsSuccessStatusCode) return Results.BadRequest(new { error = "Account o password errati." });
    var session = await s.Content.ReadFromJsonAsync<SessionReply>();
    var req = new HttpRequestMessage(HttpMethod.Post, $"{webApi}/api/v1/auth/thin/codes") { Content = JsonContent.Create(new { platformGameAccountId = session!.PlatformGameAccountId }) };
    req.Headers.Authorization = new("Bearer", session.Token);
    HttpResponseMessage code;
    try { code = await http.SendAsync(req); }
    catch (Exception e) when (e is HttpRequestException or TaskCanceledException) { return Results.Json(new { error = "Server di gioco non raggiungibile, riprova tra poco." }, statusCode: 503); }
    if (!code.IsSuccessStatusCode) return Results.Json(new { error = "Il server di gioco non ha rilasciato l'accesso." }, statusCode: 502);
    var auth = await code.Content.ReadFromJsonAsync<CodeReply>();
    // desktop=1: impaginazione a tutta finestra di ClientLab, senza pulsante né script di accesso Gameforge.
    return Results.Ok(new { url = gameUrl + (gameUrl.Contains('?') ? "&" : "?") + "desktop=1&auth=" + Uri.EscapeDataString(auth!.Code) });
});

app.Run();

record Credentials(string? Name, string? Password, string? Email);
record SessionReply(string Token, string PlatformGameAccountId);
record CodeReply(string Code);
