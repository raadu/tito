using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Tito.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class CommentMax200 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Comments are now limited to 200 characters. SQL Server won't shrink a column that
            // still holds longer text, so trim any existing long comments first.
            migrationBuilder.Sql(
                "UPDATE AttendanceRecords SET TimeInComment = LEFT(TimeInComment, 200) WHERE LEN(TimeInComment) > 200; " +
                "UPDATE AttendanceRecords SET TimeOutComment = LEFT(TimeOutComment, 200) WHERE LEN(TimeOutComment) > 200;");

            migrationBuilder.AlterColumn<string>(
                name: "TimeOutComment",
                table: "AttendanceRecords",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(500)",
                oldMaxLength: 500,
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "TimeInComment",
                table: "AttendanceRecords",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(500)",
                oldMaxLength: 500,
                oldNullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "TimeOutComment",
                table: "AttendanceRecords",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(200)",
                oldMaxLength: 200,
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "TimeInComment",
                table: "AttendanceRecords",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(200)",
                oldMaxLength: 200,
                oldNullable: true);
        }
    }
}
