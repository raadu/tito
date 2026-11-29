// Gives the API's Managed Identity read/write access to the database (least privilege: no schema changes).
// A .NET 10 "file-based app": run it directly, no project file needed.
//
//   dotnet run infra/scripts/grant-db-access.cs -- <sql-server-fqdn> <database> <web-app-name>
//
// Connects as YOU (your `az login`), who must be the server's Entra admin. Safe to run again.
#:package Microsoft.Data.SqlClient@7.1.1
#:package Microsoft.Data.SqlClient.Extensions.Azure@7.1.1
// SqlClient pulls in Pkcs 9.0.18, which has known vulnerabilities; pin the patched .NET 10 version.
#:package System.Security.Cryptography.Pkcs@10.0.15

using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;

if (args.Length != 3)
{
    Console.Error.WriteLine("Usage: dotnet run grant-db-access.cs -- <sql-server-fqdn> <database> <web-app-name>");
    return 1;
}

var (server, database, appName) = (args[0], args[1], args[2]);

// The app name becomes a SQL identifier, so only allow what App Service names can contain.
if (!Regex.IsMatch(appName, "^[A-Za-z0-9-]{2,60}$"))
{
    Console.Error.WriteLine($"Unexpected web app name: {appName}");
    return 1;
}

var connectionString =
    $"Server=tcp:{server},1433;Database={database};Authentication=Active Directory Default;Encrypt=True;Connect Timeout=120;";

// CREATE USER ... FROM EXTERNAL PROVIDER = a database user linked to the Entra identity of that name
// (here: the Web App's system-assigned Managed Identity). QUOTENAME makes the name a safe identifier.
const string sql = """
    DECLARE @sql nvarchar(max);
    IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = @name)
    BEGIN
        SET @sql = N'CREATE USER ' + QUOTENAME(@name) + N' FROM EXTERNAL PROVIDER';
        EXEC sp_executesql @sql;
    END
    SET @sql = N'ALTER ROLE db_datareader ADD MEMBER ' + QUOTENAME(@name);
    EXEC sp_executesql @sql;
    SET @sql = N'ALTER ROLE db_datawriter ADD MEMBER ' + QUOTENAME(@name);
    EXEC sp_executesql @sql;

    SELECT r.name
    FROM sys.database_role_members m
    JOIN sys.database_principals r ON r.principal_id = m.role_principal_id
    JOIN sys.database_principals u ON u.principal_id = m.member_principal_id
    WHERE u.name = @name
    ORDER BY r.name;
    """;

await using var connection = new SqlConnection(connectionString);
await connection.OpenAsync();

await using var command = new SqlCommand(sql, connection);
command.Parameters.AddWithValue("@name", appName);

await using var reader = await command.ExecuteReaderAsync();
var roles = new List<string>();
while (await reader.ReadAsync())
    roles.Add(reader.GetString(0));

Console.WriteLine($"{appName} -> {database}: {string.Join(", ", roles)}");
return 0;
