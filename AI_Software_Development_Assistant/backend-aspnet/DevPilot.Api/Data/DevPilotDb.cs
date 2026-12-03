using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;

namespace DevPilot.Api.Data;

public sealed class DevPilotDb(DbContextOptions<DevPilotDb> options) : DbContext(options)
{
    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<PendingRegistration> PendingRegistrations => Set<PendingRegistration>();
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<ProjectMember> Members => Set<ProjectMember>();
    public DbSet<Requirement> Requirements => Set<Requirement>();
    public DbSet<Story> Stories => Set<Story>();
    public DbSet<Criterion> Criteria => Set<Criterion>();
    public DbSet<Sprint> Sprints => Set<Sprint>();
    public DbSet<WorkTask> Tasks => Set<WorkTask>();
    public DbSet<ProjectDocument> Documents => Set<ProjectDocument>();
    public DbSet<RequirementConflict> Conflicts => Set<RequirementConflict>();
    public DbSet<RequirementVersion> Versions => Set<RequirementVersion>();
    public DbSet<ImpactReport> ImpactReports => Set<ImpactReport>();
    public DbSet<CriterionVerification> Verifications => Set<CriterionVerification>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<AppUser>().ToTable("app_users");
        b.Entity<PendingRegistration>().ToTable("pending_registrations");
        b.Entity<Project>().ToTable("projects");
        b.Entity<ProjectMember>().ToTable("project_members");
        b.Entity<Requirement>().ToTable("requirements");
        b.Entity<Story>().ToTable("user_stories");
        b.Entity<Criterion>().ToTable("acceptance_criteria");
        b.Entity<Sprint>().ToTable("sprints");
        b.Entity<WorkTask>().ToTable("tasks");
        b.Entity<ProjectDocument>().ToTable("documents");
        b.Entity<RequirementConflict>().ToTable("requirement_conflicts");
        b.Entity<RequirementVersion>().ToTable("requirement_versions");
        b.Entity<ImpactReport>().ToTable("requirement_impact_reports");
        b.Entity<CriterionVerification>().ToTable("criterion_verifications");

        foreach (var entity in b.Model.GetEntityTypes())
        foreach (var p in entity.GetProperties())
        {
            var snake = Regex.Replace(p.Name, "([a-z0-9])([A-Z])", "$1_$2").ToLowerInvariant();
            p.SetColumnName(snake);
            if (p.ClrType == typeof(DateTime) || p.ClrType == typeof(DateTime?))
                p.SetColumnType("datetime2");
        }
        b.Entity<AppUser>().Property(x => x.Role).HasColumnName("system_role").HasMaxLength(16);
        b.Entity<AppUser>().HasIndex(x => x.Email).IsUnique();
        b.Entity<PendingRegistration>().HasIndex(x => x.Email).IsUnique();
        b.Entity<ProjectMember>().HasIndex(x => new { x.ProjectId, x.UserId }).IsUnique();
        b.Entity<CriterionVerification>().HasIndex(x => new { x.ProjectId, x.CriterionId }).IsUnique();
        b.Entity<AppUser>().Property(x => x.Name).HasMaxLength(120);
        b.Entity<AppUser>().Property(x => x.Email).HasMaxLength(200).IsUnicode(false);
        b.Entity<AppUser>().Property(x => x.PasswordHash).HasMaxLength(100).IsUnicode(false);
        b.Entity<PendingRegistration>().Property(x => x.Name).HasMaxLength(120);
        b.Entity<PendingRegistration>().Property(x => x.Email).HasMaxLength(200).IsUnicode(false);
        b.Entity<PendingRegistration>().Property(x => x.PasswordHash).HasMaxLength(100).IsUnicode(false);
        b.Entity<PendingRegistration>().Property(x => x.OtpHash).HasMaxLength(100).IsUnicode(false);
        b.Entity<Project>().Property(x => x.Name).HasMaxLength(160);
        b.Entity<Requirement>().Property(x => x.Title).HasMaxLength(200);
        b.Entity<Story>().Property(x => x.Title).HasMaxLength(240);
        b.Entity<Sprint>().Property(x => x.Name).HasMaxLength(180);
        b.Entity<WorkTask>().Property(x => x.Title).HasMaxLength(230);
        b.Entity<ProjectDocument>().Property(x => x.Filename).HasMaxLength(255);
        b.Entity<ProjectDocument>().Property(x => x.ExternalId).HasMaxLength(100).IsUnicode(false);
        b.Entity<ProjectDocument>().Property(x => x.SourceType).HasMaxLength(20).IsUnicode(false);
        b.Entity<ProjectDocument>().Property(x => x.SourceUrl).HasMaxLength(800);
        b.Entity<ProjectDocument>().Property(x => x.Publisher).HasMaxLength(140);
        b.Entity<RequirementConflict>().Property(x => x.Kind).HasMaxLength(32);
        b.Entity<RequirementConflict>().Property(x => x.Severity).HasMaxLength(16);
        b.Entity<RequirementConflict>().Property(x => x.Status).HasMaxLength(16);
        b.Entity<RequirementConflict>().Property(x => x.DetectionMode).HasMaxLength(24);
        b.Entity<RequirementVersion>().Property(x => x.Source).HasMaxLength(40);
        b.Entity<ImpactReport>().Property(x => x.BaselineFingerprint).HasMaxLength(64);
        b.Entity<ImpactReport>().Property(x => x.Status).HasMaxLength(20);
        b.Entity<CriterionVerification>().Property(x => x.Status).HasMaxLength(20);
    }
}
