// Engine-unabhaengiger Kern (reines C++20). Dieselben Quellen werden ausserhalb von
// Unreal per CMake gebaut und getestet (siehe ../../../CMakeLists.txt).
using UnrealBuildTool;

public class SdVCore : ModuleRules
{
	public SdVCore(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.NoPCHs;
		CppStandard = CppStandardVersion.Cpp20;
		bEnableExceptions = false;
		PublicDependencyModuleNames.AddRange(new string[] { "Core" });
	}
}
