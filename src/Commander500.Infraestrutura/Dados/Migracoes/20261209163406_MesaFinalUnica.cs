using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Commander500.Infraestrutura.Dados.Migracoes
{
    /// <inheritdoc />
    public partial class MesaFinalUnica : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "FormatoFinal",
                table: "Etapas",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            // Finais criadas antes desta versão eram todas por rodadas (a colocação somava pontos).
            migrationBuilder.Sql("""UPDATE "Etapas" SET "FormatoFinal" = 'PorRodadas' WHERE "Final";""");

            migrationBuilder.AddColumn<int>(
                name: "Colocacao",
                table: "Cadeiras",
                type: "integer",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "FormatoFinal",
                table: "Etapas");

            migrationBuilder.DropColumn(
                name: "Colocacao",
                table: "Cadeiras");
        }
    }
}
