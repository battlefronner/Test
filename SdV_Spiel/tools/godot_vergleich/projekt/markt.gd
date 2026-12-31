extends Node3D
# Marktplatz aus der jetzigen Fassung: gleiche Netze, Texturen und Oberflaechen-Shader, Licht von Godot
var J: Dictionary
var ort := "res://daten/" if OS.has_feature("editor") else OS.get_executable_path().get_base_dir() + "/daten/"
var B: PackedByteArray
var cam := Camera3D.new()
var sun := DirectionalLight3D.new()
var env := Environment.new()
var himmel := ShaderMaterial.new()
var mats: Array[Material] = []
var tex := {}
var feuer: Array = []
var flammen: Array = []
var regen := GPUParticles3D.new()
var bild := TextureRect.new()
var text := Label.new()
var zust := "tag"
var drehung := Vector2.ZERO
var foto := false

func f(a) -> PackedFloat32Array: return B.slice(int(a[0]), int(a[0]) + int(a[1])).to_float32_array()
func v3(a) -> Vector3: return Vector3(a[0], a[1], a[2])

func textur(i: int) -> Texture2D:
	if i < 0: return null
	if tex.has(i): return tex[i]
	var im := Image.new()
	im.load_png_from_buffer(FileAccess.get_file_as_bytes(ort + "t%d.png" % i))
	if J.tex[i].kipp: im.flip_y()
	im.generate_mipmaps()
	tex[i] = ImageTexture.create_from_image(im)
	return tex[i]

func _ready() -> void:
	var t0 := Time.get_ticks_msec()
	get_viewport().texture_mipmap_bias = -0.6
	foto = "foto" in OS.get_cmdline_user_args()
	J = JSON.parse_string(FileAccess.get_file_as_string(ort + "szene2.json"))
	B = FileAccess.get_file_as_bytes(ort + "netz.bin")
	var U := v3(J.U)
	for m in J.mats:
		var s := ShaderMaterial.new()
		s.shader = load("res://shader/s%d.gdshader" % int(m.sh))
		s.set_shader_parameter("uU", U)
		s.set_shader_parameter("diffuse", v3(m.farbe)); s.set_shader_parameter("emissive", v3(m.emissive))
		s.set_shader_parameter("roughness", m.rauh); s.set_shader_parameter("metalness", m.metall); s.set_shader_parameter("opacity", m.op)
		s.set_shader_parameter("normalScale", m.nsc); s.set_shader_parameter("uvRep", Vector4(m.rep[0], m.rep[1], m.rep[2], m.rep[3]))
		if m.map >= 0: s.set_shader_parameter("map", textur(int(m.map)))
		if m.nmap >= 0: s.set_shader_parameter("normalMap", textur(int(m.nmap)))
		if m.rmap >= 0: s.set_shader_parameter("roughnessMap", textur(int(m.rmap)))
		for k in m.uu:
			var w = m.uu[k]
			if w is Dictionary and w.has("tex"): s.set_shader_parameter(k, textur(int(w.tex)))
			elif w is Dictionary:
				var a: Array = w.v
				s.set_shader_parameter(k, Vector2(a[0], a[1]) if a.size() == 2 else v3(a) if a.size() == 3 else Vector4(a[0], a[1], a[2], a[3]) if a.size() == 4 else null)
			elif w != null: s.set_shader_parameter(k, w)
		mats.append(s)
	for e in J.liste: netz(e)
	B = PackedByteArray()
	himmel.shader = load("res://himmel.gdshader")
	var sky := Sky.new(); sky.sky_material = himmel; sky.radiance_size = Sky.RADIANCE_SIZE_256
	env.background_mode = Environment.BG_SKY; env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.sdfgi_enabled = true; env.sdfgi_use_occlusion = true; env.sdfgi_bounce_feedback = 0.45; env.sdfgi_cascades = 5; env.sdfgi_min_cell_size = 0.25; env.sdfgi_y_scale = Environment.SDFGI_Y_SCALE_75_PERCENT
	env.ssao_enabled = true; env.ssao_radius = 1.2; env.ssao_intensity = 2.0
	env.ssil_enabled = true
	env.ssr_enabled = true; env.ssr_max_steps = 96
	env.glow_enabled = true; env.glow_intensity = 0.5; env.glow_bloom = 0.03
	env.volumetric_fog_enabled = true; env.volumetric_fog_length = 120.0
	env.tonemap_mode = Environment.TONE_MAPPER_ACES; env.tonemap_white = 8.0
	var we := WorldEnvironment.new(); we.environment = env; add_child(we)
	sun.shadow_enabled = true; sun.light_angular_distance = 0.6; sun.directional_shadow_max_distance = 160.0; sun.directional_shadow_blend_splits = true; sun.shadow_normal_bias = 1.0
	add_child(sun); add_child(cam); cam.near = 0.08; cam.far = 4000.0
	for q in J.flammen: # q[4]: Fackel, brennt nur im Dunkeln
		var fl := flamme(q[3]); fl.position = Vector3(q[0], q[1] + 0.12, q[2]); fl.set_meta("nacht", q[4] > 0); add_child(fl); flammen.append(fl)
	for q in J.lampen:
		var l := OmniLight3D.new(); l.position = Vector3(q[0], q[1], q[2]); l.light_color = Color(q[3][0], q[3][1], q[3][2]).linear_to_srgb(); l.omni_range = q[4] * 1.4; l.omni_attenuation = 1.4; l.light_size = 0.12; l.light_volumetric_fog_energy = 1.2; l.shadow_enabled = l.position.length() < 45.0; l.distance_fade_enabled = true; l.set_meta("k", q[5]); l.set_meta("nacht", q[6] > 0); add_child(l); feuer.append(l)
	regenbau()
	var ui := CanvasLayer.new(); add_child(ui); bild.set_anchors_preset(Control.PRESET_FULL_RECT); bild.expand_mode = TextureRect.EXPAND_IGNORE_SIZE; bild.visible = false; ui.add_child(bild)
	text.position = Vector2(16, 12); text.text = "WASD und Maus: bewegen   1 Tag  2 Regen  3 Nacht  4 Figur   V halten: jetzige Fassung   Esc: Ende"; text.add_theme_constant_override("outline_size", 6); text.add_theme_color_override("font_outline_color", Color.BLACK); text.visible = not foto; ui.add_child(text)
	for a in OS.get_cmdline_user_args(): # Messlaeufe: einzelne Effekte abschalten
		if a.begins_with("aus="): for x in a.substr(4).split(","): env.set(x + "_enabled", false)
	print("geladen ms ", Time.get_ticks_msec() - t0)
	if foto: fotos()
	else: Input.mouse_mode = Input.MOUSE_MODE_CAPTURED; stelle("tag")

func flamme(k: float) -> Node3D:
	var p := GPUParticles3D.new(); p.amount = 40; p.lifetime = 0.8; p.preprocess = 2.0; 
	var pm := ParticleProcessMaterial.new(); pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_SPHERE; pm.emission_sphere_radius = 0.14 * k; pm.direction = Vector3.UP; pm.spread = 8.0; pm.initial_velocity_min = 0.6; pm.initial_velocity_max = 1.3; pm.gravity = Vector3.ZERO; pm.scale_min = 0.6; pm.scale_max = 1.2
	var g := Gradient.new(); g.set_color(0, Color(1, 0.75, 0.3, 0.9)); g.set_color(1, Color(0.8, 0.12, 0.0, 0.0)); var gt := GradientTexture1D.new(); gt.gradient = g; pm.color_ramp = gt; p.process_material = pm
	var q := QuadMesh.new(); q.size = Vector2(0.17, 0.26) * k; var m := StandardMaterial3D.new(); m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES; m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD; m.vertex_color_use_as_albedo = true
	var r := GradientTexture2D.new(); r.fill = GradientTexture2D.FILL_RADIAL; r.fill_from = Vector2(0.5, 0.5); r.fill_to = Vector2(0.5, 0.0); var rg := Gradient.new(); rg.set_color(0, Color.WHITE); rg.set_color(1, Color(1, 1, 1, 0)); r.gradient = rg; m.albedo_texture = r; m.albedo_color = Color(2.2, 2.2, 2.2); q.material = m; p.draw_pass_1 = q
	return p

func regenbau() -> void:
	regen.amount = 16000; regen.lifetime = 0.9; regen.preprocess = 1.0; regen.visibility_aabb = AABB(Vector3(-20, -12, -20), Vector3(40, 24, 40)); regen.local_coords = false
	var pm := ParticleProcessMaterial.new(); pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX; pm.emission_box_extents = Vector3(16, 1, 16); pm.direction = Vector3(0.08, -1, 0); pm.spread = 1.0; pm.initial_velocity_min = 13.0; pm.initial_velocity_max = 16.0; regen.process_material = pm
	var q := QuadMesh.new(); q.size = Vector2(0.011, 0.42); var m := StandardMaterial3D.new(); m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; m.billboard_mode = BaseMaterial3D.BILLBOARD_FIXED_Y; m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; m.albedo_color = Color(0.7, 0.76, 0.85, 0.34); m.distance_fade_mode = BaseMaterial3D.DISTANCE_FADE_PIXEL_ALPHA; m.distance_fade_min_distance = 1.0; m.distance_fade_max_distance = 3.5; q.material = m; regen.draw_pass_1 = q; regen.emitting = false; add_child(regen)

func netz(e: Dictionary) -> void:
	var A := []; A.resize(Mesh.ARRAY_MAX); var P := f(e.p); var n := P.size() / 3; var fl := 0
	A[Mesh.ARRAY_VERTEX] = B.slice(int(e.p[0]), int(e.p[0]) + int(e.p[1])).to_vector3_array()
	if e.has("n"): A[Mesh.ARRAY_NORMAL] = B.slice(int(e.n[0]), int(e.n[0]) + int(e.n[1])).to_vector3_array()
	if e.has("uv"): A[Mesh.ARRAY_TEX_UV] = B.slice(int(e.uv[0]), int(e.uv[0]) + int(e.uv[1])).to_vector2_array()
	if e.has("c"): A[Mesh.ARRAY_CUSTOM0] = f(e.c); fl |= Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT
	if e.has("erde"): A[Mesh.ARRAY_CUSTOM0] = f(e.erde); fl |= Mesh.ARRAY_CUSTOM_RG_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT
	if e.has("fig"):
		var z := f(e.zone); var s := f(e.saum); var zs := PackedFloat32Array(); zs.resize(n * 2)
		for i in n: zs[i * 2] = z[i]; zs[i * 2 + 1] = s[i]
		A[Mesh.ARRAY_CUSTOM0] = zs; A[Mesh.ARRAY_CUSTOM1] = f(e.ruhe); A[Mesh.ARRAY_CUSTOM2] = f(e.karte)
		fl |= Mesh.ARRAY_CUSTOM_RG_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT | Mesh.ARRAY_CUSTOM_RGB_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM1_SHIFT | Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM2_SHIFT
	var I := B.slice(int(e.i[0]), int(e.i[0]) + int(e.i[1])).to_int32_array(); var me := ArrayMesh.new()
	for g in e.gr:
		var C := A.duplicate(); C[Mesh.ARRAY_INDEX] = I.slice(int(g[0]), int(g[0]) + int(g[1])); if C[Mesh.ARRAY_INDEX].is_empty(): continue
		me.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, C, [], {}, fl); me.surface_set_material(me.get_surface_count() - 1, mats[int(g[2])])
	if me.get_surface_count() == 0: return
	var o: GeometryInstance3D
	if e.has("inst"):
		var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.use_colors = e.has("ifarbe"); mm.mesh = me; var M := f(e.inst); mm.instance_count = M.size() / 16; var F := f(e.ifarbe) if e.has("ifarbe") else PackedFloat32Array()
		for i in mm.instance_count:
			var k := i * 16; mm.set_instance_transform(i, Transform3D(Vector3(M[k], M[k + 1], M[k + 2]), Vector3(M[k + 4], M[k + 5], M[k + 6]), Vector3(M[k + 8], M[k + 9], M[k + 10]), Vector3(M[k + 12], M[k + 13], M[k + 14])))
			if mm.use_colors: mm.set_instance_color(i, Color(F[i * 3], F[i * 3 + 1], F[i * 3 + 2]))
		o = MultiMeshInstance3D.new(); o.multimesh = mm
	else: o = MeshInstance3D.new(); o.mesh = me
	o.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if e.schatten else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(o)

func stelle(n: String) -> void:
	zust = n; var L: Dictionary = J.licht[n]; var H: Dictionary = L.himmel; var k: Array = L.k; var rn: bool = L.wetter == "rain"; var nacht: bool = L.stunde > 18
	cam.position = Vector3(k[0], k[1], -k[2]); cam.look_at(Vector3(k[3], k[4], -k[5])); cam.fov = k[6]; drehung = Vector2(cam.rotation.y, cam.rotation.x)
	sun.look_at_from_position(Vector3.ZERO, -v3(L.sonne)); sun.light_color = Color(L.farbe[0], L.farbe[1], L.farbe[2]).linear_to_srgb(); sun.light_energy = L.staerke
	for p in ["mixB", "hell", "nacht", "dreh", "dunst", "sonneK"]: himmel.set_shader_parameter(p, H[p])
	himmel.set_shader_parameter("farbe", v3(H.farbe)); himmel.set_shader_parameter("horizont", v3(H.horizont)); himmel.set_shader_parameter("sonne", v3(L.sonne))
	for p in ["tA", "tB"]:
		var im := Image.new(); im.load_jpg_from_buffer(FileAccess.get_file_as_bytes(ort + "" + H[p])); himmel.set_shader_parameter(p, ImageTexture.create_from_image(im))
	RenderingServer.global_shader_parameter_set("nass", 1.0 if rn else 0.0); regen.emitting = rn; regen.visible = rn
	for i in mats.size(): mats[i].set_shader_parameter("emissive", v3(L.emi[J.mats[i].uuid]) if L.emi.has(J.mats[i].uuid) else Vector3.ZERO)
	env.volumetric_fog_density = 0.004 if rn else 0.003 if nacht else 0.0009; env.volumetric_fog_albedo = Color(0.85, 0.88, 0.95); env.volumetric_fog_anisotropy = 0.55; env.volumetric_fog_sky_affect = 0.25
	env.sdfgi_energy = 1.3 if rn else 1.0 if nacht else 2.6
	env.fog_enabled = true; env.fog_density = L.nebel * 0.8; env.fog_light_color = Color(L.nebelF[0], L.nebelF[1], L.nebelF[2]).linear_to_srgb(); env.fog_sky_affect = 0.0
	env.tonemap_exposure = float(L.bel) * (0.58 if n == "tag" or n == "figur" else 0.72 if rn else 0.5)
	for l in feuer: l.light_energy = 4.0 * l.get_meta("k"); l.visible = L.dunkel or not l.get_meta("nacht")
	for x in flammen: x.visible = L.dunkel or not x.get_meta("nacht")
	bild.texture = ImageTexture.create_from_image(alt(n))

func alt(n: String) -> Image:
	var im := Image.new(); im.load_png_from_buffer(FileAccess.get_file_as_bytes(ort + "alt_%s.png" % n)); return im

func fotos() -> void:
	var wahl := OS.get_cmdline_user_args(); var N := 45
	for a in wahl: if a.begins_with("n="): N = int(a.substr(2))
	for n in J.licht:
		if wahl.size() > 1 and not (n in wahl): continue
		stelle(n); var t := Time.get_ticks_msec()
		for i in N: await get_tree().process_frame
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png(OS.get_environment("ZIEL") + "/neu_%s.png" % n); print(n, " ms/Bild ", (Time.get_ticks_msec() - t) / N)
	get_tree().quit()

func _process(dt: float) -> void:
	regen.global_position = cam.global_position + Vector3(0, 9, 0)
	if foto: return
	for l in feuer: l.light_energy = 4.0 * l.get_meta("k") * (0.85 + 0.25 * sin(Time.get_ticks_msec() * 0.013 + l.position.x * 9.0) * sin(Time.get_ticks_msec() * 0.007))
	var v := Vector3(float(Input.is_physical_key_pressed(KEY_D)) - float(Input.is_physical_key_pressed(KEY_A)), 0, float(Input.is_physical_key_pressed(KEY_S)) - float(Input.is_physical_key_pressed(KEY_W)))
	cam.position += cam.basis * v * dt * (12.0 if Input.is_physical_key_pressed(KEY_SHIFT) else 4.0)
	bild.visible = Input.is_physical_key_pressed(KEY_V); text.text = text.text.get_slice("   |", 0) + "   | %d Bilder/s" % Engine.get_frames_per_second()

func _input(e: InputEvent) -> void:
	if foto: return
	if e is InputEventMouseMotion: drehung -= e.relative * 0.0025; drehung.y = clampf(drehung.y, -1.5, 1.5); cam.rotation = Vector3(drehung.y, drehung.x, 0)
	if e is InputEventKey and e.pressed and not e.echo:
		match e.physical_keycode:
			KEY_1: stelle("tag")
			KEY_2: stelle("regen")
			KEY_3: stelle("nacht")
			KEY_4: stelle("figur")
			KEY_ESCAPE: get_tree().quit()
