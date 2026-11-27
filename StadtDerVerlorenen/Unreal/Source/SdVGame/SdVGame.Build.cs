// UNGETESTET - kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
using UnrealBuildTool;

public class SdVGame : ModuleRules
{
	public SdVGame(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		CppStandard = CppStandardVersion.Cpp20;
		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "InputCore", "EnhancedInput", "AIModule", "SdVCore" });
	}
}
