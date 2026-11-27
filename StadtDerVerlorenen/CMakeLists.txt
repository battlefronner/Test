# Engine-unabhaengiger Test- und Werkzeugbuild fuer den SdV-Kern.
# Kompiliert DIESELBEN Quelldateien wie das UE5-Modul Unreal/Source/SdVCore
# mit UE-aehnlichen Einschraenkungen (C++20, keine Exceptions, keine RTTI).
cmake_minimum_required(VERSION 3.20)
project(SdVCore LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

set(SDV_CORE_DIR ${CMAKE_CURRENT_SOURCE_DIR}/Unreal/Source/SdVCore)
add_library(sdvcore STATIC
  ${SDV_CORE_DIR}/Private/SdvCsv.cpp
  ${SDV_CORE_DIR}/Private/SdvStage.cpp
  ${SDV_CORE_DIR}/Private/SdvRegistry.cpp
  ${SDV_CORE_DIR}/Private/SdvWorld.cpp)
target_include_directories(sdvcore PUBLIC ${SDV_CORE_DIR}/Public)

if(MSVC)
  target_compile_options(sdvcore PUBLIC /W4 /WX /utf-8 /GR- /EHs-c-)
else()
  target_compile_options(sdvcore PUBLIC -Wall -Wextra -Wpedantic -Wshadow -Werror -fno-exceptions -fno-rtti)
endif()

add_executable(sdv_tests Tests/sdv_tests.cpp)
target_link_libraries(sdv_tests PRIVATE sdvcore)
target_compile_definitions(sdv_tests PRIVATE SDV_DATA_DIR="${CMAKE_CURRENT_SOURCE_DIR}/Data")

add_executable(sdv_tool Tools/sdv_tool.cpp)
target_link_libraries(sdv_tool PRIVATE sdvcore)

enable_testing()
add_test(NAME sdv_tests COMMAND sdv_tests)
