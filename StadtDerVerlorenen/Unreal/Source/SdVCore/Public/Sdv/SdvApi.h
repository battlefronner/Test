#pragma once

// Export-Makro fuer den Kern. In Unreal definiert UnrealBuildTool SDVCORE_API
// (dllexport im Modul SdVCore, dllimport in abhaengigen Modulen wie SdVGame).
// Ausserhalb von Unreal (CMake-Tests) ist es leer.
#if defined(SDVCORE_API)
	#define SDV_API SDVCORE_API
#else
	#define SDV_API
#endif
