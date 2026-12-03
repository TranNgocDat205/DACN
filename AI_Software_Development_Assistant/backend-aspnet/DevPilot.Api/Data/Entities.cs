using System.Text.Json.Serialization;

namespace DevPilot.Api.Data;

public abstract class BaseEntity
{
    public long Id { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
public sealed class AppUser : BaseEntity
{
    public string Name { get; set; } = "";
    public string Email { get; set; } = "";
    [JsonIgnore] public string PasswordHash { get; set; } = "";
    public string Role { get; set; } = "USER";
}
public sealed class PendingRegistration : BaseEntity
{
    public string Name { get; set; } = "";
    public string Email { get; set; } = "";
    [JsonIgnore] public string PasswordHash { get; set; } = "";
    [JsonIgnore] public string OtpHash { get; set; } = "";
    public DateTime ExpiresAt { get; set; }
    public DateTime LastSentAt { get; set; }
    public int Attempts { get; set; }
    public int SendCount { get; set; } = 1;
}
public sealed class Project : BaseEntity
{
    public string Name { get; set; } = "";
    public string Description { get; set; } = "";
    public long OwnerId { get; set; }
}
public sealed class ProjectMember : BaseEntity
{
    public long ProjectId { get; set; }
    public long UserId { get; set; }
    public string Role { get; set; } = "MEMBER";
}
public sealed class Requirement : BaseEntity
{
    public long ProjectId { get; set; }
    public string Title { get; set; } = "";
    public string Description { get; set; } = "";
    public string Priority { get; set; } = "MEDIUM";
    public string Type { get; set; } = "FUNCTIONAL";
    public string Status { get; set; } = "DRAFT";
    public string? AiAnalysis { get; set; }
}
public sealed class Story : BaseEntity
{
    public long ProjectId { get; set; }
    public long RequirementId { get; set; }
    public string Title { get; set; } = "";
    public string? Narrative { get; set; }
    public string Priority { get; set; } = "MEDIUM";
}
public sealed class Criterion : BaseEntity
{
    public long ProjectId { get; set; }
    public long StoryId { get; set; }
    public string? GivenText { get; set; }
    public string? WhenText { get; set; }
    public string? ThenText { get; set; }
}
public sealed class Sprint : BaseEntity
{
    public long ProjectId { get; set; }
    public string Name { get; set; } = "";
    public string Goal { get; set; } = "";
    public string Status { get; set; } = "PLANNED";
    public string? StartDate { get; set; }
    public string? EndDate { get; set; }
}
public sealed class WorkTask : BaseEntity
{
    public long ProjectId { get; set; }
    public long? StoryId { get; set; }
    public long? SprintId { get; set; }
    public long? AssigneeId { get; set; }
    public string Title { get; set; } = "";
    public string Description { get; set; } = "";
    public string Status { get; set; } = "TODO";
    public string Priority { get; set; } = "MEDIUM";
    public string? DueDate { get; set; }
}
public sealed class ProjectDocument : BaseEntity
{
    public long ProjectId { get; set; }
    public string Filename { get; set; } = "";
    public string ExternalId { get; set; } = "";
    public int ChunkCount { get; set; }
    public long? UploadedBy { get; set; }
    public string SourceType { get; set; } = "UPLOAD";
    public string? SourceUrl { get; set; }
    public string? Publisher { get; set; }
    public DateTime? FetchedAt { get; set; }
}
public sealed class RequirementConflict : BaseEntity
{
    public long ProjectId { get; set; }
    public long FirstRequirementId { get; set; }
    public long SecondRequirementId { get; set; }
    public string Kind { get; set; } = "";
    public string Severity { get; set; } = "MEDIUM";
    public string Explanation { get; set; } = "";
    public string Suggestion { get; set; } = "";
    public string Evidence { get; set; } = "";
    public string Status { get; set; } = "OPEN";
    public string DetectionMode { get; set; } = "llm";
    public DateTime? ReviewedAt { get; set; }
    public long? ReviewedBy { get; set; }
}
public sealed class RequirementVersion : BaseEntity
{
    public long ProjectId { get; set; }
    public long RequirementId { get; set; }
    public string? OldTitle { get; set; }
    public string? OldDescription { get; set; }
    public string? NewTitle { get; set; }
    public string? NewDescription { get; set; }
    public long? ChangedBy { get; set; }
    public string Source { get; set; } = "MANUAL";
}
public sealed class ImpactReport : BaseEntity
{
    public long ProjectId { get; set; }
    public long RequirementId { get; set; }
    public string BaselineFingerprint { get; set; } = "";
    public string? NewTitle { get; set; }
    public string? NewDescription { get; set; }
    public string? ReportJson { get; set; }
    public string Status { get; set; } = "PREVIEW";
    public long? CreatedBy { get; set; }
    public DateTime? AppliedAt { get; set; }
}
public sealed class CriterionVerification : BaseEntity
{
    public long ProjectId { get; set; }
    public long CriterionId { get; set; }
    public string Status { get; set; } = "NOT_RUN";
    public string Notes { get; set; } = "";
    public long? VerifiedBy { get; set; }
    public DateTime? VerifiedAt { get; set; }
}
