#pragma once

// Export-Makro fuer den Kern. In Unreal definiert UnrealBuildTool SDVCORE_API als
// DLLEXPORT (im Modul SdVCore) bzw. DLLIMPORT (in abhaengigen Modulen wie SdVGame).
// Diese beiden Makros stammen aus dem Plattform-Header von Unreal, den die
// engine-unabhaengigen Kerndateien sonst nicht einbinden - daher hier explizit.
// Ausserhalb von Unreal (CMake-Tests) ist SDV_API leer.
#if defined(SDVCORE_API)
	#include "HAL/Platform.h"
	#define SDV_API SDVCORE_API
#else
	#define SDV_API
#endif
