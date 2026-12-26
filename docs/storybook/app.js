(() => {
  const THEMES = {
    PostIndustrial: {
      bg: "#050607", surface: "#0e1012", elevated: "#1b1e21",
      glass: "#0e1012", hairline: "none", glow: "none",
      focusRing: "0 0 0 2px #ffaa72",
      text: "#f3f2eb", text2: "#c5cbcb", muted: "#9da7aa",
      border: "#303539", borderStrong: "#687175",
      accent: "#ff713d", accentHover: "#ff9564",
      success: "#9bd8b2", warning: "#f6cb73", danger: "#ff8176",
      reduced: false, layer: "bm_effects.ThemeService.PostIndustrial"
    },
    DarkAero: {
      bg: "#070a10", surface: "#0c111a", elevated: "#131a28",
      glass: "rgba(12,17,26,0.78)",
      hairline: "inset 0 1px 0 rgba(140,205,225,0.14)",
      glow: "radial-gradient(960px 520px at 16% -8%, rgba(60,153,184,0.11), transparent 62%), radial-gradient(760px 440px at 88% 12%, rgba(61,155,133,0.06), transparent 60%)",
      focusRing: "0 0 0 2px rgba(82,178,207,0.45)",
      text: "#dce6f0", text2: "#96abbf", muted: "#728ca3",
      border: "rgba(140,205,225,0.14)", borderStrong: "rgba(140,205,225,0.28)",
      accent: "#3c99b8", accentHover: "#52b2cf",
      success: "#3d9b85", warning: "#b88b4a", danger: "#c96b77",
      reduced: false, layer: "bm_effects.ThemeService.Custom(bm_theme.ThemePreset.DarkAero, false, 450u32)"
    },
    Obsidian: {
      bg: "#0a0c10", surface: "#12161f", elevated: "#1b212e",
      glass: "rgba(18,22,31,0.82)",
      hairline: "inset 0 1px 0 rgba(226,232,245,0.10)",
      glow: "none",
      focusRing: "0 0 0 2px rgba(102,179,255,0.45)",
      text: "#f2f5fa", text2: "#b4c0d4", muted: "#8896ad",
      border: "rgba(226,232,245,0.14)", borderStrong: "rgba(226,232,245,0.28)",
      accent: "#58a6ff", accentHover: "#79b8ff",
      success: "#3fb950", warning: "#e3b341", danger: "#f85149",
      reduced: false, layer: "bm_effects.ThemeService.Obsidian"
    },
    Paper: {
      bg: "#f7f6f2", surface: "#ffffff", elevated: "#efece4",
      glass: "rgba(255,255,255,0.88)",
      hairline: "inset 0 1px 0 rgba(255,255,255,0.7)",
      glow: "none",
      focusRing: "0 0 0 2px rgba(26,95,214,0.35)",
      text: "#16181d", text2: "#474d59", muted: "#606775",
      border: "rgba(22,24,29,0.12)", borderStrong: "rgba(22,24,29,0.28)",
      accent: "#1a5fd6", accentHover: "#134cb0",
      success: "#1a7f37", warning: "#9a6700", danger: "#cf222e",
      reduced: false, layer: "bm_effects.ThemeService.Paper"
    },
    Swiss: {
      bg: "#f4f4f2", surface: "#fcfcfb", elevated: "#e8e8e4",
      glass: "rgba(252,252,251,0.92)",
      hairline: "none",
      glow: "none",
      focusRing: "0 0 0 2px rgba(217,43,32,0.40)",
      text: "#111111", text2: "#3d3d3d", muted: "#595959",
      border: "rgba(17,17,17,0.16)", borderStrong: "#111111",
      accent: "#d92b20", accentHover: "#b51f16",
      success: "#177245", warning: "#b45309", danger: "#b91c1c",
      reduced: false, layer: "bm_effects.ThemeService.Swiss"
    },
    HighContrast: {
      bg: "#000000", surface: "#0a0a0a", elevated: "#141414",
      glass: "#0a0a0a",
      hairline: "none",
      glow: "none",
      focusRing: "0 0 0 2px #ffe600",
      text: "#ffffff", text2: "#e6e6e6", muted: "#cccccc",
      border: "#b0b0b0", borderStrong: "#ffffff",
      accent: "#4cc2ff", accentHover: "#80d4ff",
      success: "#54f278", warning: "#ffe600", danger: "#ff6666",
      reduced: true, layer: "bm_effects.ThemeService.HighContrast"
    }
  };

  const STORIES = StoryCatalog;
  const CATEGORIES = ["All", ...new Set(STORIES.map(story => story.cat))];

  const ALL_STUDIOS = [
    { slug: "web_agent_driver", title: "Agent Driver Studio", pkg: "bm_ui_driver", desc: "AI-native @eN control console, NDJSON protocol, MCP tools and a live component inspector." },
    { slug: "web_ai_sandbox", title: "AI Sandbox Studio", pkg: "bm_tensor_ops", desc: "F32/int8 tensor ops & RoPE, lossless byte-level BPE, IVF-Flat vector ANN & fuel-bounded BXVM v1 bytecode VM." },
    { slug: "web_atmos_cmd", title: "Atmos & Cmd Studio", pkg: "bm_sky_atmos", desc: "Rayleigh/Mie sky, 3D OBB decals, fuzzy command palette & branching undo DAG." },
    { slug: "web_avatar_voxel", title: "Avatar & Voxel GI Studio", pkg: "bm_voxel_gi", desc: "3D DDA voxel room, gaze/viseme avatar, shader graph sphere & window.__bloodmagic." },
    { slug: "web_canvas_pro", title: "Canvas Pro", pkg: "bm_canvas_pro", desc: "Infinite pan/zoom spatial canvas with SIMD frustum culling." },
    { slug: "web_chart_studio", title: "Chart Studio", pkg: "bm_charts", desc: "4-pane EMA splines, OHLCV candles, bars and heatmap." },
    { slug: "web_cine_lod", title: "Cine & LOD Studio", pkg: "bm_camera_rig", desc: "Catmull-Rom camera rail, LOD hysteresis, OKLCH harmony/CVD & DAG task Gantt." },
    { slug: "web_cinema_studio", title: "Cinema Studio", pkg: "bm_cinema_core", desc: "5-shot PBR/wireframe cinema rig, BeatGrid, SRT, Cornell path tracer & OKLCH audit." },
    { slug: "web_code_canvas", title: "Code Canvas", pkg: "bm_richtext", desc: "100K-line virtualized editor with 11-kind tokenizer." },
    { slug: "web_collab_studio", title: "Collab Studio", pkg: "bm_crdt_text", desc: "Offline-first 2-peer RGA collaborative text & LWW whiteboard." },
    { slug: "web_csg_nav", title: "CSG & NavMesh Studio", pkg: "bm_csg_solid", desc: "CSG booleans, NavMesh A*+Funnel, SVG flattener & 3D LUT color grading." },
    { slug: "web_datagrid_studio", title: "DataGrid Studio", pkg: "bm_table", desc: "100K-row sortable, filterable virtualized grid." },
    { slug: "web_devtools_studio", title: "DevTools Studio", pkg: "bm_devtools", desc: "Box-model inspector, WCAG audit and GPU waterfall." },
    { slug: "web_dock_studio", title: "Dock Studio", pkg: "bm_dock", desc: "Binary split-tree docking window manager." },
    { slug: "web_effects_studio", title: "Effects Studio", pkg: "bm_effects", desc: "Interactive service/layer/bundle middleware playground." },
    { slug: "web_fluid_sdf", title: "Fluid + SDF Studio", pkg: "bm_fluid_fx", desc: "2D Navier-Stokes Stable Fluids, CSG 3D SDF raymarcher & 2D CSS-Grid auto-fit/dense/RTL solver." },
    { slug: "web_form_studio", title: "Form Studio", pkg: "bm_forms", desc: "Validated controls, OKLCH picker and tag combobox." },
    { slug: "web_gpui_agent", title: "GPUI Agent Studio", pkg: "bm_gpui_bridge", desc: "Step the ABI v5 swapchain, diff semantic trees, tear off panes and inspect CPU/GPU flamegraphs." },
    { slug: "web_fluid_sheet", title: "Fluid & Sheet Studio", pkg: "bm_fluid_3d", desc: "PostIndustrial 3D smoke plume, procedural PBR tiles, reactive formula DAG & Thompson NFA regex." },
    { slug: "web_kinetic_board", title: "Kinetic Board", pkg: "bm_splitflap", desc: "144-drum Solari split-flap, VFD and Nixie showcase." },
    { slug: "web_lidar_scan", title: "LIDAR Scan", pkg: "bm_lidar", desc: "Spatial point-cloud and depth scan showcase." },
    { slug: "web_magic_page", title: "Magic Page", pkg: "bm_magic_motion", desc: "4-page kinetic console: ARM wavefront, Swarm, Meridian Island & HALFTONE FanDial." },
    { slug: "web_history_studio", title: "Survey History", pkg: "bm_map_time", desc: "Compare two flights, play a season of satellite views or trace the construction of a six-level station." },
    { slug: "web_signals_studio", title: "Field Signals", pkg: "bm_map_signals", desc: "Slice a weather radar volume, follow the Toutle River gauges or inspect your own sensor logs." },
    { slug: "web_umbra_studio", title: "Umbra Studio", pkg: "bm_light_controls", desc: "Scrub the Cassini recording, inspect frequency peaks, open local audio or play the light field." },
    { slug: "web_schematic_studio", title: "Schematic Studio", pkg: "bm_schematic", desc: "Measure moving parts, cut a local OBJ or STL, print an assembly drawing and follow Cassini’s final orbits." },
    { slug: "web_strata_studio", title: "Strata Studio", pkg: "bm_strata", desc: "Inspect terrain, towers, station devices and globe routes. Draw an elevation section and export a vector print." },
    { slug: "web_blueprint_studio", title: "Blueprint Studio", pkg: "bm_map_plans", desc: "Explore a six-level wireframe over surveyed terrain. Inspect smart devices and doors, trace plans and export a drawing set." },
    { slug: "web_map_studio", title: "Map Atlas Studio", pkg: "bm_map_tiles", desc: "Trace walking routes, measure boundaries and inspect offline vector tiles. Explore Earth, stars, field imagery, survey control and LiDAR." },
    { slug: "web_audio_master", title: "Audio Pro & Mastering Studio", pkg: "bm_audio_lufs", desc: "ITU-R BS.1770-4 / EBU R128 loudness & 4x true-peak normalizer, STFT Wiener denoiser + de-esser + de-clicker, 8x8 Hadamard FDN reverb, BWF/RF64/Fixed-LPC lossless codecs, PeakCache capture & 6-band RBJ EQ." },
    { slug: "web_industrial_bus", title: "Industrial Bus Studio", pkg: "bm_modbus_wire", desc: "Modbus RTU/TCP register bank (framing-only), NMEA/UBX GNSS sky-plot (redacted coords), W3C trace waterfall & 5-class PII redactor, and CNC G-code lookahead planner." },
    { slug: "web_markdown_studio", title: "Markdown Studio", pkg: "bm_markdown", desc: "Streaming CommonMark/GFM rich-document engine." },
    { slug: "web_motion_comp", title: "Motion Comp Studio", pkg: "bm_compositor_nodes", desc: "Blend layers, animate type, inspect motion vectors and read the waveform and vectorscope." },
    { slug: "web_net_proto", title: "Net Proto Studio", pkg: "bm_http_codec", desc: "HTTP/1.1 & WS framing w/ smuggling guards, DNS compression DoS guards, PCAP/BPF-lite flows & 3-hop AIMD/GE net sim." },
    { slug: "web_nodegraph_studio", title: "NodeGraph Studio", pkg: "bm_nodegraph", desc: "Bezier DAG graph with magnetic port snapping." },
    { slug: "web_ocean_vol", title: "Ocean & Volumetric Studio", pkg: "bm_water_fft", desc: "FFT storm ocean, twilight god-rays, subdivided sculptural arch & MCP 2024-11-05 console." },
    { slug: "web_optics_glass", title: "Optics Glass", pkg: "bm_optics", desc: "WGSL liquid glass refraction and Fresnel dispersion." },
    { slug: "web_overlay_studio", title: "Overlay Studio", pkg: "bm_overlay", desc: "Menus, popovers, focus-trapped modals and tooltips." },
    { slug: "web_patch_bay", title: "Patch Bay", pkg: "bm_patchbay", desc: "Modular analog patch-cable routing showcase." },
    { slug: "web_policy_mesh", title: "Policy Mesh Studio", pkg: "bm_policy_eval", desc: "Explicit-deny RBAC/ABAC w/ CIDR, wire-only JWS claims audit (redacted), 4 rate limiters + Vegas AIMD & circuit-breaker mesh." },
    { slug: "web_pipeline_ops", title: "Pipeline Ops Studio", pkg: "bm_build_dag", desc: "Content-addressed SHA-256 build DAG & critical path, durable LIFO Saga workflow FSM w/ CRC32C replay, layered TOML/.env provenance & sandboxed XSS-safe templates." },
    { slug: "web_prism_canvas", title: "Prism Canvas", pkg: "bm_studio", desc: "Spatial workspace with shared headers, tabs and a live inspector." },
    { slug: "web_probe_graph", title: "Probe & Graph Studio", pkg: "bm_gi_probes", desc: "L2 SH9 GI probes, Barnes-Hut/DAG graph, scoped hotkey router & TLV/CRC32C inspector." },
    { slug: "web_quant_ledger", title: "Quant Ledger Studio", pkg: "bm_ledger_double", desc: "Exact Int128 double-entry SHA-256 ledger, FIFO L2 order book matching, Black-Scholes Greeks + VaR/MaxDD & FIX 4.4 redacted wire framing (framing-only)." },
    { slug: "web_storage_engine", title: "Storage Engine Studio", pkg: "bm_lsm_memtable", desc: "LSM-Tree SSTable & leveled compaction, Bloom/HLL++/Count-Min/Quantile/MinHash sketches, zone-aware Consistent Hash Ring + Maglev O(1) & CRC32C WAL + 4KB slotted-page S3-FIFO cache." },
    { slug: "web_sigint_sdr", title: "SIGINT SDR & RF Bus Studio", pkg: "bm_sdr_iq", desc: "Complex I/Q baseband DDC/CIC/AGC + PSD waterfall, QPSK/16-QAM/CPFSK + Costas CFO lock, Mode-S ADS-B & AIS !AIVDM framing (redacted, framing-only), Fresnel/ITU-R RF link budget, RS/Viterbi FEC, BLE GATT & CAN-FD/DBC." },
    { slug: "web_flight_control", title: "Flight Control Studio", pkg: "bm_ekf_fusion", desc: "Mahony quaternion AHRS + 9-state Joseph-form INS/GNSS EKF w/ Mahalanobis spoof gate, SDA DARE/LQR/LQG optimal control, MAVLink v2 redacted framing & Dubins + S-curve tracking." },
    { slug: "web_crypto_wire", title: "Crypto Wire Studio", pkg: "bm_asn1_x509", desc: "Strict ASN.1 DER & X.509v3 PEM inspector, RFC 8949 CDE CBOR & COSE_Sign1/Mac0, RFC 8439 ChaCha20-Poly1305 + HKDF-SHA256 & OpenSSH SSHSIG/cert-v01 wire codec (redacted)." },
    { slug: "web_physics_sim", title: "Physics Sim Studio", pkg: "bm_orbit_sgp4", desc: "NORAD TLE RK4+J2 orbital ground-track & pass radar, 2D Yee FDTD Maxwell wave interference, SPICE MNA AC Bode + Shockley diode transient & 2D Triangular Thermal FEM solver." },
    { slug: "web_formal_verify", title: "Formal Verify Studio", pkg: "bm_sat_cdcl", desc: "CDCL SAT 8-Queens/Petersen/PHP(4,3) w/ RUP proof checker, stratified Datalog semi-naive fixpoint & provenance, exact-rational Simplex/Diff-Logic w/ Farkas UNSAT & zero-import WASM 1.0 fuel VM." },
    { slug: "web_genomics_bio", title: "Genomics Bio Studio", pkg: "bm_seq_align", desc: "Studio #75 Milestone: Gotoh affine SW/NW + BLOSUM62 & FM-Index BWT, JC69/K2P NJ/UPGMA phylogenetics w/ RF distance, Zuker MFE + McCaskill BPP RNA folding & protein pI/Kyte-Doolittle/Chou-Fasman biophysics." },
    { slug: "web_mech_aero", title: "Mech Aero Studio", pkg: "bm_truss_fea", desc: "300+ API Packages Milestone: 2D Truss & Euler-Bernoulli FEA w/ buckling, NACA 4-digit Hess-Smith panel Cp & streamlines, D2Q9 LBM CFD vorticity wake & 2D/3D GJK/EPA/TOI collision." },
    { slug: "web_algebra_compute", title: "Algebra Compute Studio", pkg: "bm_bigint_nt", desc: "8192-bit BigInt + Miller-Rabin/Pollard-Rho/CRT/Tonelli-Shanks, exact radix-2 NTT over Z/998244353Z + GF(p) roots & redacted Shamir, symbolic AST diff/Taylor/Hessian & certified Interval Newton + 2D B&B." },
    { slug: "web_quantum_sim", title: "Quantum Sim Studio", pkg: "bm_qubit_sim", desc: "Exact statevector circuits & CHSH Bell violation, Grover/QPE/Teleportation, [[25,1,5]] Surface Code MWPM + Steane/Laflamme QEC & RK4 Lindblad Bloch-sphere dissipative dynamics." },
    { slug: "web_glyphfit", title: "Terminal 3D & GlyphFit Studio", pkg: "bm_glyphfit_core", desc: "Direction-aware 2x3 6D ShapeVector terminal glyph fitting vs 1D density (up to 9.8x edge sharpness gain), 11 analytical charsets (Sextant64 64/64, Braille256), 2-cluster K-Means RGBA color, 9 B/cell sticky anti-flicker, zero-alloc terminal 3D rasterizer, Braille charts & ANSI diff." },
    { slug: "web_edge_ml", title: "Edge ML Studio", pkg: "bm_tensor_quant", desc: "Zero-alloc Q8_0/Q4_0/Q4_K quantization + RMSNorm/SwiGLU, Standard/NTK/YaRN RoPE + GQA SlidingWindow KV-cache, 63.2 KiB 80-bin Log-Mel/MFCC/VAD & hot-swap LoRA + Temperature Scaling ECE/PR-floors." },
    { slug: "web_cad_geom", title: "CAD & NURBS Geometry Studio", pkg: "bm_halfedge_mesh", desc: "Half-edge Loop/QEM/Taubin meshes (Gauss-Bonnet <1e-10), Shewchuk exact Delaunay/CDT + clipped Voronoi CVT (100% PoU), 3D BSP CSG booleans + SAH BVH (13.4x), rational NURBS curves/surfaces, 2D vector booleans, LM sketch constraints & OBJ/STL/PLY I/O." },
    { slug: "web_compiler_ssa", title: "Compiler, SSA & Graph Studio", pkg: "bm_cfg_ssa", desc: "CHK dominators & Cytron-Ferrante SSA, SCCP/GVN/ADCE/LICM w/ equivalence proof, Linear Scan vs Chaitin-Briggs regalloc + 2.0x DAG scheduler, 4.5 KiB fixed-slab metered VM w/ O(1) TailCall, packrat PEG parser, Tarjan/Dinic graphs, cron & JSON Schema." },
    { slug: "web_vision_cv", title: "Vision, CV & Document Studio", pkg: "bm_cv_edges", desc: "Zero-alloc Canny/Harris/Shi-Tomasi/FAST-9, Otsu/Morph/Union-Find CCL & bit-exact Meijster EDT, Hartley-DLT RANSAC + 2D FFT Phase Correlation, 5-op HDR/CLAHE/Bilateral/CIEDE2000, ISO QR/1D barcodes & %PDF-1.4 xref." },
    { slug: "web_db_engine", title: "SQL & Columnar DB Studio", pkg: "bm_sql_parse", desc: "Pratt SQL parser/type-checker w/ idempotent roundtrip, System-R bitmask DP join optimizer & equi-depth histograms, MVCC+SSI Write Skew/Phantom abort, zero-alloc 1024-row vectorized HashAgg/RadixJoin w/ RLE/Dict/Delta codecs, BM25F full-text, B+Tree KV & JSONPath." },
    { slug: "web_codec_lab", title: "Codec Lab Studio", pkg: "bm_lz_match", desc: "Studio #87: Zero-alloc LZ77 Optimal-DP w/ pre-trained dicts, rANS4/tANS/Order-1 (<0.05 b/sym above Shannon H(X), >2x-3x vs Huffman), O(n) SA-IS BWT+MTF+RLE0 & 2D Mallat CDF 5/3 (0-err lossless) + CDF 9/7 progressive bitplane wavelet codec." },
    { slug: "web_sparse_pde", title: "Sparse PDE Studio", pkg: "bm_sparse_csr", desc: "Zero-alloc sparse CSR/RCM (15.6x collapse) & IC(0)/ILU(0), preconditioned CG/BiCGSTAB/GMRES(m) (6.2x-12.4x to <1e-12), Lanczos Fiedler + Cheeger + heat-kernel exp(-tL) & 5-level O(N) Geometric Multigrid FMG (235x over RBGS)." },
    { slug: "web_bayes_causal", title: "Bayes + Causal Studio", pkg: "bm_kalman_pf", desc: "Zero-alloc Merwe UKF/RTS (>=2.2x MSE)/SIR-PF bimodal tracking, Adams-MacKay BOCPD + bit-exact PELT + >=90% conformal bands, Symplectic Leapfrog HMC/NUTS + Split-Rhat (<1.05) & Pearl Bayes-Ball/Backdoor/Frontdoor/Doubly-Robust AIPW." },
    { slug: "web_sim_reliability", title: "Sim + Reliability Studio", pkg: "bm_des_sim", desc: "Zero-alloc DES FEL & 95% Student-t batch-means CIs, Erlang-B/C + Jackson Open & Closed MVA queueing networks, GSPN vanishing-state elimination & CTMC steady-state solver, and exact bridge Fault Tree MOCUS MCS, Birnbaum/RAW importance, Weibull fit & Markov TMR availability." },
    { slug: "web_channel_code", title: "Channel Code Studio", pkg: "bm_ldpc_bp", desc: "Zero-alloc QC-LDPC Tanner Layered/SPA/NMS Belief Propagation, Arikan N=256 Bhattacharyya Polar Codes & CRC-11 CA-SCL (L=8), 3GPP LTE Turbo BCJR Log-MAP with live EXIT Chart tunnel, and Raptor-Lite Robust Soliton peeling + GF(2) inactivation fountain codes." },
    { slug: "web_manifold_opt", title: "Manifold Opt Studio", pkg: "bm_ipm_qp", desc: "Full-bleed 3D raymarched WebGL2 & Metal optical instrument: Mehrotra IPM QP central path in glass paraboloid, refractive Lorentz cone ADMM Moreau beams, Gomory laser-cut MILP crystal polytope, and Johnson-potential min-cost flow + Hungarian loom." },
    { slug: "web_broadcast_show", title: "Broadcast Show Studio", pkg: "bm_mp4_isobmff", desc: "ISO BMFF/CMAF box muxer & seek, 188B MPEG-2 TS PAT/PMT/PES & 33-bit PTS wrap, BOLA+EWMA HLS/DASH ABR & OSC/DMX512/Art-Net/sACN show control." },
    { slug: "web_film_render", title: "Film Render Studio", pkg: "bm_film_timeline", desc: "Programmable motion-film NLE timeline (29.97 DF/60fps, precomps, EDL/OTIO), closed-form springs, live 160x100 RGBA8 SDF rasterizer & karaoke captions." },
    { slug: "web_reach_mesh", title: "Reach Mesh & Doors Studio", pkg: "bm_reach_core", desc: "Carrier-neutral Reach wire contract (13 ALPNs, AcceptGate 4001..4009, stand-alone Door), conformance kit, AES67/video media, ConnectRace, pairing custody, DoorSeatPool, WoL/Presence FSM & Merkle asset blobs." },
    { slug: "web_robotics_slam", title: "Robotics SLAM Studio", pkg: "bm_pid_mpc", desc: "Anti-windup PID/Kalman/MPC-lite, inflated A*/Dijkstra/Theta* LOS planner, 6-DOF DH DLS-IK & 2D ICP/pose-graph SLAM." },
    { slug: "web_sci_compute", title: "Sci Compute Studio", pkg: "bm_stats_prob", desc: "Stats/probability & OLS/bootstrap, dense LU/Cholesky/QR/Eig/SVD, BFGS/Nelder-Mead/Simplex LP & RK45/Velocity-Verlet/stiff ODEs." },
    { slug: "web_signature_showcase", title: "Signature Showcase", pkg: "bm_app", desc: "Unified multi-primitive BloodMagic showcase." },
    { slug: "web_shadow_midi", title: "Shadow & MIDI Studio", pkg: "bm_soft_shadows", desc: "CSM/PCSS soft shadows, SDF bevel FX, rich block editor & 16-step MIDI arpeggiator." },
    { slug: "web_sigint_feed", title: "SIGINT Feed Studio", pkg: "bm_media_ingest", desc: "1+5 multiview YUV/NV12 mosaic, SRTLA/HLS ingest, MQTT sensor bus & UPnP/DB discovery." },
    { slug: "web_spatial_master", title: "Spatial Master Studio", pkg: "bm_spatial_hrtf", desc: "Woodworth ITD/ILD HRTF & FOA ACN/SN3D, LR4 3-band dynamics & 4x true-peak limiter, PV/WSOLA pitch-time & granular shimmer." },
    { slug: "web_strand_hsm", title: "Strand & HSM Studio", pkg: "bm_spline_mesh", desc: "Bishop spline sweeper, XPBD hair strands, CSV pivot lab & hierarchical statechart." },
    { slug: "web_sync_telemetry", title: "Sync Telemetry Studio", pkg: "bm_wire_rpc", desc: "Multiplexed CRC32C wire RPC, 3-node CRDT convergence, Gorilla DoD+XOR LTTB time-series & event replay DAG." },
    { slug: "web_synth_rig", title: "Synth & Rig Studio", pkg: "bm_synth_dsp", desc: "FABRIK IK puppet, PolyBLEP/FFT synth & 3D L-System growth with window.__bloodmagic." },
    { slug: "web_terrain_audio", title: "Terrain & Audio Studio", pkg: "bm_terrain_erosion", desc: "Hydraulic/thermal terrain erosion, SAH BVH raycast, modular audio DAG & Flexbox solver." },
    { slug: "web_timeline_studio", title: "Timeline Studio", pkg: "bm_timeline", desc: "Multi-track keyframe sequencer and easing curves." },
    { slug: "web_toast_studio", title: "Toast & Sheet Studio", pkg: "bm_toast_sheet", desc: "Physics toasts and 4-edge snap-detent drawers." },
    { slug: "web_transport_raft", title: "Transport Raft Studio", pkg: "bm_raft_core", desc: "5-node Raft consensus w/ partitions, RFC 9000 QUIC varint/frame codec, TLS 1.3 wire framing (not crypto) & SDP/RTP/RTCP jitter." },
    { slug: "web_tree_studio", title: "Tree Studio", pkg: "bm_tree", desc: "100K-node outliner with fuzzy filter and DnD." },
    { slug: "web_vault_cas", title: "Vault CAS Studio", pkg: "bm_crypto_hash", desc: "SHA-256/BLAKE2s/HKDF, LZ4F/Huffman codecs, domain-separated Merkle CAS & GC, BPD1 delta & 3-way merge." },
    { slug: "web_vector_studio", title: "Vector Studio", pkg: "bm_vector", desc: "Earcut polygon triangulation, gradients and icons." },
    { slug: "web_voice_vqe", title: "Voice VQE Lab", pkg: "bm_audio_vqe", desc: "Compare voice quality, track pitch and formants, and test a simulated microphone array and routing matrix." },
    { slug: "web_vfx_icons", title: "Materials & VFX Studio", pkg: "bm_materials", desc: "Procedural PBR materials, GPU particle/ribbon swarm, rubber-band spring lab & analytical SDF vector icons." },
    { slug: "web_xpbd_motion", title: "Physics & Motion Studio", pkg: "bm_xpbd", desc: "XPBD cloth/collider, Motion FSM, Gray-Scott reaction-diffusion & window.__bloodmagic." }
  ];

  const params = new URLSearchParams(location.search);
  const osMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const initialStory = STORIES.find(s => s.name === params.get("story")) || STORIES[0];
  const variants = { square: "Square", chamfered: "Chamfered", rounded: "Rounded" };
  const state = {
    theme: Object.hasOwn(THEMES, params.get("theme")) ? params.get("theme") : "PostIndustrial",
    edges: StudioUI.edges,
    reducedMotion: params.get("reduced") === "1",
    minContrast: 450,
    cat: "All",
    query: "",
    selected: initialStory.name,
    studioOverride: null,
    view: "preview"
  };

  const el = (id) => document.getElementById(id);
  const studioCount = ALL_STUDIOS.length;
  document.title = `BloodMagic Storybook — ${STORIES.length} Components & ${studioCount} Live WASM Studios`;
  el("catalog-totals").textContent = `${STORIES.length} components  /  ${studioCount} studios`;
  el("studio-count").textContent = `${studioCount} ↗`;
  document.querySelector('[data-view="studios"]').textContent = `All studios (${studioCount})`;

  function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    const n = parseInt(clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function srgbToLinear(c) {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function contrastRatio(hexA, hexB) {
    const [r1, g1, b1] = hexToRgb(hexA);
    const [r2, g2, b2] = hexToRgb(hexB);
    const l1 = 0.2126 * srgbToLinear(r1) + 0.7152 * srgbToLinear(g1) + 0.0722 * srgbToLinear(b1);
    const l2 = 0.2126 * srgbToLinear(r2) + 0.7152 * srgbToLinear(g2) + 0.0722 * srgbToLinear(b2);
    const hi = Math.max(l1, l2);
    const lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  }

  function resolvedTheme() {
    const base = THEMES[state.theme];
    const ratio = contrastRatio(base.text, base.bg);
    const escalated = Math.round(ratio * 100) < state.minContrast;
    const tok = escalated ? THEMES.HighContrast : base;
    return {
      requested: state.theme,
      name: escalated ? "HighContrast" : state.theme,
      tok,
      escalated,
      reduced: base.reduced || state.reducedMotion || osMotion.matches,
      ratio: contrastRatio(tok.text, tok.bg)
    };
  }

  function serviceLayers(res) {
    const layers = [THEMES[state.theme].layer];
    if (state.minContrast > 450) layers.push(`bm_effects.ThemeService.WithMinContrast(${state.minContrast}u32)`);
    if (res.reduced && !THEMES[state.theme].reduced) layers.push("bm_effects.ThemeService.WithReducedMotion(true)");
    if (res.name !== "PostIndustrial" || state.edges !== "square") {
      layers.push(`bm_effects.ThemeService.WithEdges(.${variants[state.edges]})`);
    }
    return layers;
  }

  function provideExpression(res) {
    const layers = serviceLayers(res);
    if (layers.length === 1) return "provide { " + layers[0] + " }";
    return layers.map(layer => "provide { " + layer + " } { ").join("") + "…" + " }".repeat(layers.length);
  }

  function wrapper(res) {
    const layers = serviceLayers(res);
    const indent = i => "    ".repeat(i);
    const start = layers.map((layer, i) => `${indent(i)}provide { ${layer} } {`);
    const end = layers.map((_, i) => indent(layers.length - 1 - i) + "}");
    return [...start, indent(layers.length) + "let contrast = bm_effects.check_theme_contrast()?", ...end].join("\n");
  }

  // A design preview can pass its last settings into the full studio.
  // Keep this local to the current Storybook tab.
  const launchSettings = new Map();
  function studioUrl(slug, mode) {
    const query = new URLSearchParams();
    if (Number.isInteger(mode)) {
      query.set("mode", mode);
      for (const [key,value] of Object.entries(launchSettings.get(slug) || {})) query.set(key,value);
    }
    if (slug === "web_blueprint_studio") query.set("site", "campus");
    if (state.edges !== "square") query.set("edges", state.edges);
    if (resolvedTheme().reduced) query.set("reduced", "1");
    return `../${slug}/index.html${query.size ? "?" + query : ""}`;
  }

  function fnv1aHex(bytes) {
    let h = 0xcbf29ce484222325n;
    const prime = 0x100000001b3n;
    const mask = 0xffffffffffffffffn;
    for (let i = 0; i < bytes.length; i++) {
      h = ((h ^ BigInt(bytes[i])) * prime) & mask;
    }
    return "0x" + h.toString(16).padStart(16, "0");
  }

  const { width, height, entries } = StoryPanels;
  const bytesPerPanel = width * height * 4;
  const reference = (theme, edges) => entries.find(entry => entry.theme === theme && entry.edges === edges);
  const hashHex = entry => BigInt(entry.hash).toString(16).padStart(16, "0");
  let panelData;

  async function loadPanels() {
    const response = await fetch("./panels.rgba.gz");
    if (!response.ok) throw new Error("Missing reference data");
    let bytes = await response.arrayBuffer();
    // Static hosts can also serve this file with Content-Encoding gzip.
    const header = new Uint8Array(bytes, 0, 2);
    if (header[0] === 0x1f && header[1] === 0x8b) {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
      bytes = await new Response(stream).arrayBuffer();
    }
    if (bytes.byteLength !== entries.length * bytesPerPanel) throw new Error("Invalid reference data");
    return bytes;
  }

  function drawReference(bytes, key) {
    const theme = el("diff-theme-" + key).value;
    const edge = el("diff-edge-" + key).value;
    const entry = reference(theme, edge);
    const offset = entries.indexOf(entry) * bytesPerPanel;
    const rgba = new Uint8ClampedArray(bytes, offset, bytesPerPanel);
    if (fnv1aHex(rgba) !== "0x" + hashHex(entry)) throw new Error("Reference hash mismatch");
    const canvas = el("diff-canvas-" + key);
    canvas.getContext("2d").putImageData(new ImageData(rgba, width, height), 0, 0);
    el("cap-" + key).textContent = "FNV-1a  " + hashHex(entry);
    return rgba;
  }

  function setupDiff() {
    el("diff-size").textContent = width + " × " + height;
    for (const canvas of document.querySelectorAll(".diff-frame canvas")) {
      canvas.width = width;
      canvas.height = height;
    }
    for (const key of ["a", "b"]) {
      const palette = el("diff-theme-" + key);
      for (const btn of document.querySelectorAll(".seg-btn")) {
        palette.add(new Option(btn.textContent, btn.dataset.theme));
      }
      const edge = el("diff-edge-" + key);
      for (const [value, label] of Object.entries(variants)) edge.add(new Option(label, value));
    }
    for (const control of document.querySelectorAll(".diff-card input, .diff-card select")) {
      control.addEventListener("change", runDiff);
    }
    const zoom = document.querySelectorAll("[data-zoom]");
    for (const button of zoom) button.onclick = () => {
      for (const b of zoom) b.setAttribute("aria-pressed", b === button);
      document.querySelector(".diff-canvases").classList.toggle("corner", button.dataset.zoom === "corner");
    };
  }

  let lastTheme, lastEdges;
  function selectReference() {
    const { name } = resolvedTheme();
    if (lastTheme === name && lastEdges === state.edges) return;
    lastTheme = name;
    lastEdges = state.edges;
    el("diff-theme-a").value = el("diff-theme-b").value = name;
    el("diff-edge-a").value = state.edges;
    el("diff-edge-b").value = state.edges === "square" ? "chamfered" : "square";
  }

  function toast(msg) {
    const node = el("toast");
    node.textContent = msg;
    node.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { node.hidden = true; }, 1800);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        toast("Copied to clipboard");
        return;
      }
    } catch (_) {}
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    toast("Copied to clipboard");
  }

  function applyTheme() {
    const res = resolvedTheme();
    const r = document.documentElement.style;
    r.setProperty("--bg", res.tok.bg);
    r.setProperty("--surface", res.tok.surface);
    r.setProperty("--glass", res.tok.glass);
    r.setProperty("--hairline", res.tok.hairline);
    r.setProperty("--bg-glow", res.tok.glow);
    r.setProperty("--focus-ring", res.tok.focusRing);
    r.setProperty("--elevated", res.tok.elevated);
    r.setProperty("--text", res.tok.text);
    r.setProperty("--text-2", res.tok.text2);
    r.setProperty("--muted", res.tok.muted);
    r.setProperty("--border", res.tok.border);
    r.setProperty("--border-strong", res.tok.borderStrong);
    r.setProperty("--accent", res.tok.accent);
    r.setProperty("--accent-hover", res.tok.accentHover);
    r.setProperty("--success", res.tok.success);
    r.setProperty("--warning", res.tok.warning);
    r.setProperty("--danger", res.tok.danger);
    document.body.classList.toggle("reduced-motion", res.reduced);
    document.documentElement.dataset.edges = state.edges;
    document.documentElement.dataset.reducedMotion = String(res.reduced);
    document.documentElement.dataset.preset = res.name;
    r.colorScheme = ["Paper", "Swiss"].includes(res.name) ? "light" : "dark";
    document.querySelectorAll(".seg-btn").forEach(b => {
      const on = b.dataset.theme === state.theme;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    document.querySelectorAll("[data-edge]").forEach(b => {
      b.setAttribute("aria-pressed", String(b.dataset.edge === state.edges));
    });
    el("compact-theme").value = state.theme;
    el("nav-playground").href = StudioUI.catalogURL("../index.html", state.theme, state.reducedMotion);
    el("nav-api").href = StudioUI.catalogURL("../api/", state.theme, state.reducedMotion);
    el("nav-guides").href = StudioUI.catalogURL("../guides/", state.theme, state.reducedMotion);
    const rmBtn = el("btn-reduced-motion");
    rmBtn.setAttribute("aria-pressed", String(res.reduced));
    rmBtn.disabled = osMotion.matches || THEMES[state.theme].reduced;
    rmBtn.title = osMotion.matches ? "Reduced motion enabled in system settings"
      : rmBtn.disabled ? "High contrast uses reduced motion" : "Reduce motion in the preview";

    const badge = el("contrast-badge");
    const tier = res.ratio >= 7 ? "AAA" : res.ratio >= 4.5 ? "AA" : "LOW";
    badge.textContent = `${res.ratio.toFixed(2)}:1 ${tier}`;
    badge.classList.toggle("fail", res.ratio < 4.5);

    el("provide-expr").textContent = provideExpression(res);
    el("escalation-tag").hidden = !res.escalated;
    el("motion-state").textContent = res.reduced ? "Reduced motion" : "Motion on";

    renderTokens(res);
    renderStory();
    renderStudiosGrid();
    selectReference();
    if (state.view === "diff") runDiff();
  }

  function renderCategories() {
    const menu = el("cat-filters");
    menu.replaceChildren(...CATEGORIES.map(cat => {
      const count = cat === "All" ? STORIES.length : STORIES.filter(s => s.cat === cat).length;
      return new Option(`${cat === "All" ? "All categories" : cat}  (${count})`, cat);
    }));
    menu.value = state.cat;
  }

  function selectStory(name) {
    state.selected = name;
    state.studioOverride = null;
    renderStoryList();
    if (state.view === "studios") setView("preview");
    else renderStory();
  }

  function filteredStories() {
    const q = state.query.trim().toLowerCase();
    return STORIES.filter((s) => {
      if (state.cat !== "All" && s.cat !== state.cat) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.desc.toLowerCase().includes(q) || s.cat.toLowerCase().includes(q);
    });
  }

  function renderStoryList() {
    const list = el("story-list");
    list.innerHTML = "";
    const items = filteredStories();
    const selectedVisible = items.some(s => s.name === state.selected);
    el("story-count").textContent = items.length;
    const compact = el("compact-catalog");
    compact.replaceChildren(new Option("Choose a component", ""), ...items.map(s => new Option(s.name, s.name)));
    compact.value = selectedVisible ? state.selected : "";
    compact.disabled = items.length === 0;
    if (items.length === 0) {
      const empty = document.createElement("div");
      empty.style.padding = "12px";
      empty.style.color = "var(--muted)";
      empty.textContent = "No matching components.";
      list.appendChild(empty);
      return;
    }
    items.forEach((s) => {
      const btn = document.createElement("button");
      btn.className = "story-item" + (state.selected === s.name ? " active" : "");
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", String(state.selected === s.name));
      const left = document.createElement("span");
      left.textContent = s.name;
      btn.dataset.story = s.name;
      btn.tabIndex = s.name === state.selected || (s === items[0] && !selectedVisible) ? 0 : -1;
      const right = document.createElement("span");
      right.className = "story-item-meta";
      if (s.pure) right.innerHTML += '<span class="dot dot-core" title="caps: [] pure core"></span>';
      if (s.studio) right.innerHTML += '<span class="dot dot-studio" title="Live WASM studio available"></span>';
      btn.append(left, right);
      btn.addEventListener("click", () => {
        selectStory(s.name);
        list.querySelector(".active")?.focus({ preventScroll: true });
      });
      list.appendChild(btn);
    });
  }

  function renderTokens(res) {
    const grid = el("swatch-grid");
    const pairs = [
      ["bg_canvas", res.tok.bg], ["bg_surface", res.tok.surface],
      ["bg_elevated", res.tok.elevated], ["text_primary", res.tok.text],
      ["text_muted", res.tok.muted], ["accent", res.tok.accent],
      ["success", res.tok.success], ["warning", res.tok.warning]
    ];
    grid.innerHTML = pairs.map(([k, v]) => `
      <div class="swatch">
        <span class="swatch-chip" style="background:${v}"></span>
        <div>
          <div class="swatch-name">${k}</div>
          <div class="swatch-hex">${v}</div>
        </div>
      </div>
    `).join("");

    el("token-theme").textContent = res.name === "PostIndustrial" ? "Industrial" : res.name;
    el("props-meta").textContent = "Primary text on canvas";
  }

  function buildMiniPreview(story, res, code) {
    const stage = el("mini-stage");
    stage.innerHTML = "";
    const hash = hashHex(reference(res.name, state.edges));
    el("preview-hash").textContent = "Panel ref  " + hash;
    el("preview-hash").title = "Compare panels using the native FNV-1a reference";
    el("preview-label").textContent = StoryPreview.mount(stage, { ...story, code }, res, {
      open: () => setView("studio"), copyText, contrastRatio,
      initial: launchSettings.get(story.studio),
      setLaunch(settings) {
        launchSettings.set(story.studio,settings);
        el("btn-open-studio").href = studioUrl(story.studio, StudioAvailability.entryMode(story.name));
      },
      onChange: () => { el("api-code").textContent = snippetFor(story, res); }
    });
  }

  function renderStory() {
    const story = STORIES.find((s) => s.name === state.selected) || STORIES[0];
    const res = resolvedTheme();
    const override = state.view === "studio" && ALL_STUDIOS.find(s => s.slug === state.studioOverride);
    const standalone = override && override.slug !== story.studio && override.pkg !== story.name;
    el("story-title").textContent = override ? override.title : story.name;
    el("story-cat").textContent = standalone ? override.pkg : story.cat;
    el("story-caps").textContent = standalone ? "Web studio" : story.pure ? "caps: []" : "Host / FFI";
    el("story-verify").hidden = standalone || !story.verify;
    const wasm = el("story-wasm");
    if (!standalone && story.wasmKb) {
      wasm.hidden = false;
      wasm.textContent = `${story.wasmKb.toFixed(1)} KB WASM`;
    } else {
      wasm.hidden = true;
    }
    el("story-desc").textContent = override ? override.desc : story.desc;
    el("tab-preview").textContent = StoryPreview.label(story);
    el("story-reference").href = StudioUI.catalogURL("../api/" + story.name + ".html", state.theme, state.reducedMotion);
    updateLocation(story);

    const openBtn = el("btn-open-studio");
    if (state.studioOverride || story.studio) {
      openBtn.hidden = false;
      openBtn.href = studioUrl(state.studioOverride || story.studio, StudioAvailability.entryMode(story.name));
    } else {
      openBtn.hidden = true;
    }

    el("api-title").textContent = story.name + " / Example";
    const code = snippetFor(story, res);
    el("api-code").textContent = code || "No code example is published for this component.";
    el("btn-copy-head").hidden = el("btn-copy-api").hidden = !code;
    el("provide-section").hidden = code === wrapper(res);
    el("provide-code").textContent = wrapper(res);

    renderEmbed();
    if (state.view === "preview") buildMiniPreview(story, res, code);
  }

  function snippetFor(story, res) {
    if (!story.code?.trim()) return "";
    if (story.name === "bm_icon_pack") return StoryPreview.iconSnippet();
    if (story.name === "bm_effects") return wrapper(res);
    if (story.name === "bm_tokens") {
      return story.code.replace(".Square, false", "." + variants[state.edges] + ", " + res.reduced);
    }
    if (story.name === "bm_app") {
      const preset = { Obsidian: "ObsidianDark", Swiss: "SwissMinimal", Paper: "PaperLight" };
      return story.code.replace(".PostIndustrial", "." + (preset[res.name] || res.name));
    }
    const names = {
      PostIndustrial: "post_industrial", Paper: "paper_light", Swiss: "swiss_minimal",
      Obsidian: "obsidian_dark", HighContrast: "high_contrast", DarkAero: "dark_aero"
    };
    const base = "bm_theme.theme_" + names[res.name] + "()";
    const edges = ".with_edges(." + variants[state.edges] + ")";
    const motion = res.reduced ? ".with_reduced_motion(true)" : "";
    const code = story.code.replaceAll("bm_theme.theme_post_industrial()", base + edges + motion);
    if (["bm_font", "bm_text_gpu", "bm_text_shaper"].includes(story.name)) return StoryPreview.typeSnippet(code);
    if (story.name === "bm_wm") return StoryPreview.workspaceSnippet(code);
    if (story.name === "bm_anim" || story.name === "bm_ui_draw") return StoryPreview.responseSnippet(code);
    return code;
  }

  function updateLocation(story) {
    const url = new URL(location.href);
    const sync = (key, value) => value ? url.searchParams.set(key, value) : url.searchParams.delete(key);
    sync("story", story.name);
    sync("view", state.view === "preview" ? null : state.view);
    sync("theme", state.theme === "PostIndustrial" ? null : state.theme);
    sync("edges", state.edges === "square" ? null : state.edges);
    sync("reduced", state.reducedMotion ? "1" : null);
    if (url.href !== location.href) history.replaceState(null, "", url);
  }

  function renderEmbed() {
    const story = STORIES.find(s => s.name === state.selected);
    const slug = state.studioOverride || story.studio;
    const frame = el("studio-iframe");
    el("studio-bar").hidden = el("iframe-wrap").hidden = !slug;
    el("no-studio").hidden = Boolean(slug);
    if (!slug || state.view !== "studio") {
      frame.removeAttribute("src");
      el("studio-direct-link").removeAttribute("href");
    }
    if (state.view !== "studio") return;
    if (!slug) {
      const preview = StoryPreview.label(story);
      const info = StudioAvailability.forStory(story, ALL_STUDIOS, preview);
      el("availability-title").textContent = info.title;
      el("availability-label").textContent = story.name;
      el("availability-detail").textContent = info.detail;
      el("return-preview").textContent = preview;
      const shared = el("shared-studio");
      shared.hidden = !info.host;
      if (info.host) {
        shared.href = studioUrl(info.host.slug, info.mode);
        shared.textContent = "Open " + info.label + " ↗";
      } else {
        shared.removeAttribute("href");
        shared.textContent = "";
      }
      return;
    }
    const title = ALL_STUDIOS.find(s => s.slug === slug)?.title || story.name;
    el("studio-bar-label").textContent = frame.title = title;
    const url = studioUrl(slug, StudioAvailability.entryMode(story.name));
    if (frame.getAttribute("src") !== url) frame.setAttribute("src", url);
    el("studio-direct-link").href = url;
  }

  function setView(view) {
    state.view = view;
    if (view !== "studio") state.studioOverride = null;
    document.querySelectorAll(".tab-btn").forEach((b) => {
      const active = b.dataset.view === view;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", String(active));
      b.tabIndex = active ? 0 : -1;
    });
    document.querySelectorAll(".view-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `view-${view}`);
    });
    StoryPreview.unmount();
    renderStory();
    if (view === "diff") runDiff();
  }

  async function runDiff() {
    let a, b;
    try {
      if (!panelData) {
        el("diff-stats").textContent = "Loading native panels…";
        panelData = loadPanels();
      }
      const bytes = await panelData;
      a = drawReference(bytes, "a");
      b = drawReference(bytes, "b");
    } catch {
      panelData = undefined;
      for (const canvas of document.querySelectorAll(".diff-frame canvas")) {
        canvas.getContext("2d").clearRect(0, 0, width, height);
      }
      el("cap-a").textContent = el("cap-b").textContent = "";
      el("diff-stats").textContent = "Reference data unavailable. Serve the docs folder over HTTP and check the generated Storybook files.";
      return;
    }
    const tolerance = Math.max(0, Math.min(255, Math.trunc(Number(el("diff-tol").value) || 0)));
    const limit = Math.max(0, Math.min(10000, Math.round(Number(el("diff-max-pct").value) * 100) || 0));
    el("diff-tol").value = tolerance;
    el("diff-max-pct").value = limit / 100;
    const out = new ImageData(width, height);
    let changed = 0, maxDelta = 0;
    for (let i = 0; i < a.length; i += 4) {
      const delta = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i+1] - b[i+1]),
        Math.abs(a[i+2] - b[i+2]), Math.abs(a[i+3] - b[i+3]));
      maxDelta = Math.max(maxDelta, delta);
      if (delta > tolerance) {
        changed++;
        // Emphasize faint seams without washing out changes in the signal.
        const level = Math.sqrt(delta / 255);
        out.data[i] = 123 + level * 256;
        out.data[i+1] = 39 + level * 136;
        out.data[i+2] = 20 + level * 87;
      } else {
        const luma = 6 + (a[i] + 2*a[i+1] + a[i+2]) / 12;
        out.data[i] = luma;
        out.data[i+1] = luma + 2;
        out.data[i+2] = luma + 3;
      }
      out.data[i+3] = 255;
    }
    el("diff-canvas-out").getContext("2d").putImageData(out, 0, 0);

    // Match bm_storybook.diff_buffers_rgba, including sub-percent thresholds.
    const total = width * height;
    const pass = changed * 10000 <= limit * total;
    const fraction = changed * 100 / total;
    // A threshold can split values that display as the same hundredth.
    const digits = !pass && Math.floor(fraction * 100) === limit ? 5 : 2;
    const percent = fraction.toFixed(digits);
    el("diff-stats").innerHTML = `
      <div class="diff-stat ${pass ? "pass" : "fail"}">Result<b>${pass ? "Pass" : "Fail"}</b></div>
      <div class="diff-stat">Changed area<b>${percent}%</b></div>
      <div class="diff-stat">Pixels changed<b>${changed} <small>/ ${total}</small></b></div>
      <div class="diff-stat">Largest delta<b>${maxDelta} <small>/ 255</small></b></div>
    `;
  }

  function renderStudiosGrid() {
    const grid = el("studios-grid");
    grid.innerHTML = ALL_STUDIOS.map((s) => `
      <article class="studio-card">
        <div class="studio-card-title">${s.title}</div>
        <div class="studio-card-pkg">${s.pkg} &middot; ../${s.slug}/</div>
        <div class="studio-card-desc">${s.desc}</div>
        <div class="studio-card-actions">
          <button class="ghost-btn" data-embed="${s.slug}" data-pkg="${s.pkg}">Run here</button>
          <a class="primary-btn" href="${studioUrl(s.slug)}" target="_blank" rel="noopener noreferrer">Open studio &#8599;</a>
        </div>
      </article>
    `).join("");

    grid.querySelectorAll("[data-embed]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slug = btn.dataset.embed;
        const pkg = btn.dataset.pkg;
        const match = STORIES.find(st => st.studio === slug) || STORIES.find(st => st.name === pkg);
        if (match) state.selected = match.name;
        state.studioOverride = slug;
        renderStoryList();
        el("story-list").querySelector(".active")?.scrollIntoView({ block: "nearest" });
        setView("studio");
      });
    });
  }

  const presetMenu = el("compact-theme");
  document.querySelectorAll(".seg-btn").forEach((btn) => {
    presetMenu.add(new Option(btn.textContent, btn.dataset.theme));
    btn.addEventListener("click", () => {
      state.theme = btn.dataset.theme;
      applyTheme();
    });
  });

  presetMenu.addEventListener("change", () => {
    state.theme = presetMenu.value;
    applyTheme();
  });
  document.querySelectorAll("[data-edge]").forEach(btn => btn.addEventListener("click", () => {
    state.edges = btn.dataset.edge;
    applyTheme();
  }));
  osMotion.addEventListener("change", applyTheme);
  el("cat-filters").addEventListener("change", event => {
    state.cat = event.target.value;
    renderStoryList();
  });
  el("compact-catalog").addEventListener("change", event => {
    if (event.target.value) selectStory(event.target.value);
  });
  el("story-list").addEventListener("keydown", event => {
    const items = [...event.currentTarget.querySelectorAll("button")];
    const current = items.indexOf(event.target);
    const next = { ArrowDown: current + 1, ArrowUp: current - 1, Home: 0, End: items.length - 1 }[event.key];
    if (next == null) return;
    event.preventDefault();
    const item = items[Math.max(0, Math.min(next, items.length - 1))];
    item.click();
    el("story-list").querySelector(".active").scrollIntoView({ block: "nearest" });
  });

  el("btn-reduced-motion").addEventListener("click", () => {
    state.reducedMotion = !state.reducedMotion;
    applyTheme();
  });

  el("sel-min-contrast").addEventListener("change", (e) => {
    state.minContrast = parseInt(e.target.value, 10) || 450;
    applyTheme();
  });

  el("search-input").addEventListener("input", (e) => {
    state.query = e.target.value;
    renderStoryList();
  });

  el("btn-clear-search").addEventListener("click", () => {
    state.query = "";
    el("search-input").value = "";
    renderStoryList();
    el("search-input").focus();
  });

  const tabs = [...document.querySelectorAll(".tab-btn")];
  tabs.forEach((btn, index) => {
    const view = btn.dataset.view;
    if (!btn.id) btn.id = "tab-" + view;
    const panel = el("view-" + view);
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", btn.id);
    btn.setAttribute("aria-controls", panel.id);
    btn.tabIndex = btn.classList.contains("active") ? 0 : -1;
    btn.addEventListener("click", () => setView(view));
    btn.addEventListener("keydown", event => {
      const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (next == null) return;
      event.preventDefault();
      const target = tabs[(next + tabs.length) % tabs.length];
      target.focus();
      target.click();
    });
  });
  for (const [button, view] of [["return-preview", "preview"], ["browse-studios", "studios"]]) {
    el(button).addEventListener("click", () => {
      setView(view);
      el("tab-" + view).focus({ preventScroll: true });
    });
  }

  el("btn-show-studios").addEventListener("click", () => setView("studios"));
  el("btn-copy-head").addEventListener("click", () => copyText(el("api-code").textContent));
  el("btn-copy-api").addEventListener("click", () => copyText(el("api-code").textContent));
  el("btn-copy-provide").addEventListener("click", () => copyText(el("provide-code").textContent));
  el("preview-hash").addEventListener("click", () => {
    lastTheme = undefined;
    selectReference();
    setView("diff");
  });
  el("btn-run-diff").addEventListener("click", runDiff);
  el("btn-reload-iframe").addEventListener("click", () => {
    const iframe = el("studio-iframe");
    const src = iframe.getAttribute("src");
    if (src) iframe.setAttribute("src", src);
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "/" && !e.target.matches("input,textarea,select,[contenteditable]")) {
      e.preventDefault();
      el("search-input").focus();
    }
  });

  renderCategories();
  renderStoryList();
  setupDiff();
  applyTheme();
  el("story-list").querySelector(".active")?.scrollIntoView({ block: "nearest" });
  const view = params.get("view");
  if (["api", "diff", "studios", "studio"].includes(view)) setView(view);
})();
