// UNGETESTET - kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
using UnrealBuildTool;

public class StadtDerVerlorenenTarget : TargetRules
{
	public StadtDerVerlorenenTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Game;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.AddRange(new string[] { "SdVCore", "SdVGame" });
	}
}
