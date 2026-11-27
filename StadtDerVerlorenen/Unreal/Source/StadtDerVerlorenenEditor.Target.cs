// UNGETESTET – kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
using UnrealBuildTool;

public class StadtDerVerlorenenEditorTarget : TargetRules
{
	public StadtDerVerlorenenEditorTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Editor;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.AddRange(new string[] { "SdVCore", "SdVGame" });
	}
}
