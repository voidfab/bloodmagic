# Package catalog

505 libraries and 54 tools, generated from [`catalog/packages.txt`](catalog/packages.txt) by [`bm_catalog`](tools/bm_catalog/).

- **Core**: supported foundations. Depends only on other core packages.
- **App**: powers a core studio. Usable, but shaped by that studio.
- **Experimental**: works and has tests, but may change, merge or go away.

## Core logic

217 packages in `libs/core`: app plumbing, protocols, storage, maths and simulation.

### App foundations

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_core`](libs/core/bm_core/) | Core | Frame pacing, frame statistics and dirty tracking |
| [`bm_app`](libs/core/bm_app/) | Experimental | Application shell that combines theme, layout, docking, forms and plugins |
| [`bm_theme`](libs/core/bm_theme/) | Core | Six themes, edge profiles, contrast checks and spring motion |
| [`bm_tokens`](libs/core/bm_tokens/) | Experimental | Design tokens with Oklab ramps, exported to Blood, CSS, WGSL and JSON |
| [`bm_layout`](libs/core/bm_layout/) | Core | Single-pass flexbox, split-pane and constraint layout |
| [`bm_plugin`](libs/core/bm_plugin/) | Core | Capability-scoped plugin registry and lifecycle hooks |
| [`bm_effects`](libs/core/bm_effects/) | Core | UI services, middleware layers and linear guards |
| [`bm_signals`](libs/core/bm_signals/) | Core | Glitch-free reactive signals with batching and undo |
| [`bm_anim`](libs/core/bm_anim/) | Core | Interruptible springs, FLIP transitions and scroll momentum |
| [`bm_state_machine`](libs/core/bm_state_machine/) | Experimental | Hierarchical statecharts with history and Mermaid export |
| [`bm_undo_tree`](libs/core/bm_undo_tree/) | Experimental | Branching undo and redo with checkpoints |
| [`bm_a11y`](libs/core/bm_a11y/) | Experimental | Accessibility tree, focus management and live announcements |
| [`bm_parallel`](libs/core/bm_parallel/) | Experimental | Columnar UI data, SIMD hit testing and structured parallelism |
| [`bm_task_graph`](libs/core/bm_task_graph/) | Experimental | Deterministic task scheduling with critical path and trace export |
| [`bm_storybook`](libs/core/bm_storybook/) | Experimental | Component stories, edge previews and visual diffs |
| [`bm_docgen`](libs/core/bm_docgen/) | Experimental | API documentation extractor and search index |
| [`bm_perf_lab`](libs/core/bm_perf_lab/) | Experimental | WASM size budgets, frame budgets and visual regression gates |
| [`bm_perf_profiler`](libs/core/bm_perf_profiler/) | Experimental | CPU and GPU flamegraphs, percentiles and Chrome Trace export |

### Agents and automation

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_ui_driver`](libs/core/bm_ui_driver/) | App | Lets an agent inspect and drive an app through stable element references |
| [`bm_ui_inspector_mcp`](libs/core/bm_ui_inspector_mcp/) | Experimental | Semantic UI tree diffs, locators and action replay over MCP |
| [`bm_mcp_server`](libs/core/bm_mcp_server/) | Experimental | MCP server core with JSON-RPC framing and capability guards |
| [`bm_driver_suite`](libs/core/bm_driver_suite/) | Experimental | Scenario runner with flake detection and JUnit reports |
| [`bm_scene_script`](libs/core/bm_scene_script/) | Experimental | Text format for 3D scenes, with overlap and layout audits |
| [`bm_vsh_sandbox`](libs/core/bm_vsh_sandbox/) | Experimental | In-memory shell and file system with strict limits |
| [`bm_wasm_fuel`](libs/core/bm_wasm_fuel/) | Experimental | WebAssembly interpreter with fuel limits |
| [`bm_expr_vm`](libs/core/bm_expr_vm/) | Experimental | Fuel-limited expression compiler and virtual machine |
| [`bm_oath_proofs`](libs/core/bm_oath_proofs/) | Experimental | Sorting and search routines that return checkable proofs |
| [`bm_agent_workflow`](libs/core/bm_agent_workflow/) | Experimental | Deterministic agent DAG pipeline planner with retries, breakers and SHA-256 receipt ledgers |

### Data, documents and storage

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_json_query`](libs/core/bm_json_query/) | Experimental | JSONPath and jq-style queries with redaction and structural diffs |
| [`bm_schema_valid`](libs/core/bm_schema_valid/) | Experimental | JSON parsing and schema validation |
| [`bm_config_toml`](libs/core/bm_config_toml/) | Experimental | Layered TOML and .env configuration with provenance |
| [`bm_template_ast`](libs/core/bm_template_ast/) | Experimental | Sandboxed templates with safe escaping |
| [`bm_stream_md`](libs/core/bm_stream_md/) | Experimental | Incremental Markdown parser that emits block patches |
| [`bm_doc_compose`](libs/core/bm_doc_compose/) | Core | Pure GFM Markdown document composer, TOC generator & link/heading structure auditor |
| [`bm_regex_lite`](libs/core/bm_regex_lite/) | Experimental | Linear-time regular expressions |
| [`bm_glob_match`](libs/core/bm_glob_match/) | Experimental | Linear-time globs, .gitignore rules and path-route shadow audits |
| [`bm_peg_parser`](libs/core/bm_peg_parser/) | Experimental | Packrat PEG parser with bounded memory |
| [`bm_pdf_mini`](libs/core/bm_pdf_mini/) | Experimental | Small PDF writer and verifier |
| [`bm_qr_barcode`](libs/core/bm_qr_barcode/) | Experimental | QR codes and 1D barcodes |
| [`bm_stored_zip`](libs/core/bm_stored_zip/) | App | Reader and deterministic writer for stored ZIP files |
| [`bm_bin_inspect`](libs/core/bm_bin_inspect/) | Core | Pure magic-byte binary sniffer, Shannon entropy profiler, strings extractor & 80-col hexdump |
| [`bm_git_inspect`](libs/core/bm_git_inspect/) | Core | Pure Git object, commit/tag SSH-signature, tree, PACK/pkt-line parser & repo hygiene auditor |
| [`bm_binary_pack`](libs/core/bm_binary_pack/) | Experimental | Varints, checksums and tagged binary frames |
| [`bm_proto_codec`](libs/core/bm_proto_codec/) | Core | Pure Protobuf v3 wire codec, .proto schema validator & industrial wire dissector |
| [`bm_table_csv`](libs/core/bm_table_csv/) | Core | Pure RFC 4180 CSV/TSV parser, schema profiler, filter/group-by & ASCII table engine |
| [`bm_sql_parse`](libs/core/bm_sql_parse/) | Experimental | SQL parser and type checker |
| [`bm_sql_lite`](libs/core/bm_sql_lite/) | Experimental | Small embedded SQL engine |
| [`bm_rel_plan`](libs/core/bm_rel_plan/) | Experimental | Join optimizer with histograms |
| [`bm_columnar_vec`](libs/core/bm_columnar_vec/) | Experimental | Vectorized columnar query execution |
| [`bm_mvcc_txn`](libs/core/bm_mvcc_txn/) | Experimental | Snapshot and serializable transactions |
| [`bm_btree_kv`](libs/core/bm_btree_kv/) | Experimental | Ordered B+Tree key-value store with snapshots |
| [`bm_lsm_memtable`](libs/core/bm_lsm_memtable/) | Experimental | LSM tree with SSTables and compaction |
| [`bm_wal_frames`](libs/core/bm_wal_frames/) | Experimental | Write-ahead log frames and a slotted-page cache |
| [`bm_fulltext_index`](libs/core/bm_fulltext_index/) | Experimental | Full-text search with BM25F ranking |
| [`bm_timeseries_db`](libs/core/bm_timeseries_db/) | Experimental | Compressed time series, downsampling and anomaly detection |
| [`bm_prob_sketch`](libs/core/bm_prob_sketch/) | Experimental | Bloom, HyperLogLog, Count-Min, quantile and MinHash sketches |
| [`bm_consistent_ring`](libs/core/bm_consistent_ring/) | Experimental | Consistent hashing and Maglev tables |
| [`bm_event_replay`](libs/core/bm_event_replay/) | Experimental | Branching event log with checkpoints and time travel |
| [`bm_crdt_state`](libs/core/bm_crdt_state/) | Experimental | Convergent counters, sets and maps |
| [`bm_merkle_cas`](libs/core/bm_merkle_cas/) | Experimental | Content-addressed store with Merkle proofs |
| [`bm_patch_diff`](libs/core/bm_patch_diff/) | Experimental | Binary deltas, unified patches and three-way merge |

### Compression and coding

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_compress_lz`](libs/core/bm_compress_lz/) | Experimental | LZ4, delta and Huffman codecs |
| [`bm_lz_match`](libs/core/bm_lz_match/) | Experimental | LZ77 match finding with greedy, lazy and optimal parsing |
| [`bm_ans_entropy`](libs/core/bm_ans_entropy/) | Experimental | rANS, tANS and Huffman entropy coding |
| [`bm_bwt_mtf`](libs/core/bm_bwt_mtf/) | Experimental | Burrows-Wheeler and move-to-front transforms |
| [`bm_wavelet_codec`](libs/core/bm_wavelet_codec/) | Experimental | Lossless and progressive wavelet image coding |
| [`bm_fec_codec`](libs/core/bm_fec_codec/) | Experimental | Reed-Solomon, Hamming and Viterbi error correction |
| [`bm_ldpc_bp`](libs/core/bm_ldpc_bp/) | Experimental | LDPC codes with belief propagation |
| [`bm_polar_code`](libs/core/bm_polar_code/) | Experimental | Polar codes with list decoding |
| [`bm_turbo_bcjr`](libs/core/bm_turbo_bcjr/) | Experimental | Turbo codes with BCJR decoding |
| [`bm_rateless_lt`](libs/core/bm_rateless_lt/) | Experimental | Fountain codes for recovering lost packets |

### Networking and protocols

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_wire_rpc`](libs/core/bm_wire_rpc/) | Experimental | Framed RPC with checksums and backpressure |
| [`bm_http_codec`](libs/core/bm_http_codec/) | App | HTTP/1.1 and WebSocket framing |
| [`bm_openapi_route`](libs/core/bm_openapi_route/) | Core | Pure typed HTTP param router, route-collision auditor & OpenAPI 3.1 spec generator |
| [`bm_dns_wire`](libs/core/bm_dns_wire/) | Experimental | DNS and mDNS messages |
| [`bm_quic_frame`](libs/core/bm_quic_frame/) | Experimental | QUIC packet headers and frames |
| [`bm_tls_record`](libs/core/bm_tls_record/) | Experimental | TLS 1.3 record framing and inspection, without cryptography |
| [`bm_sdp_rtp`](libs/core/bm_sdp_rtp/) | Experimental | SDP, RTP and RTCP |
| [`bm_ssh_wire`](libs/core/bm_ssh_wire/) | Experimental | SSH keys, signatures and certificates on the wire |
| [`bm_pcap_inspect`](libs/core/bm_pcap_inspect/) | Experimental | Packet capture parsing, filters and flows |
| [`bm_net_sim`](libs/core/bm_net_sim/) | Experimental | Network simulator with loss, latency and congestion control |
| [`bm_raft_core`](libs/core/bm_raft_core/) | Experimental | Raft consensus state machine |
| [`bm_rate_governor`](libs/core/bm_rate_governor/) | Experimental | Token bucket, sliding window, GCRA and adaptive limits |
| [`bm_circuit_mesh`](libs/core/bm_circuit_mesh/) | Experimental | Circuit breakers and bulkheads |
| [`bm_syslog_cef`](libs/core/bm_syslog_cef/) | Experimental | Syslog, CEF and trace context with redaction |
| [`bm_otel_metrics`](libs/core/bm_otel_metrics/) | Core | Pure Prometheus/OpenMetrics codec, W3C traceparent & multi-window SLO burn-rate engine |
| [`bm_media_ingest`](libs/core/bm_media_ingest/) | Experimental | Video ingest contracts for NDI, SRT, HLS, RTSP and WebRTC |
| [`bm_device_discovery`](libs/core/bm_device_discovery/) | Experimental | UPnP, SSDP, mDNS and database discovery |
| [`bm_sensor_bus`](libs/core/bm_sensor_bus/) | Experimental | Sensor pub-sub with MQTT wildcards and alerts |
| [`bm_reach_core`](libs/core/bm_reach_core/) | Experimental | Reach wire contract and connection admission |
| [`bm_reach_kit`](libs/core/bm_reach_kit/) | Experimental | Reach conformance rules and fault injection |
| [`bm_reach_client`](libs/core/bm_reach_client/) | Experimental | Route racing, reconnects and route memory |
| [`bm_reach_media`](libs/core/bm_reach_media/) | Experimental | Audio and video over RTP for Reach |
| [`bm_reach_pairing`](libs/core/bm_reach_pairing/) | Experimental | Device pairing, invites and approvals |
| [`bm_reach_doors`](libs/core/bm_reach_doors/) | Experimental | Door seats, WebTransport and SCTP channels |
| [`bm_reach_wake`](libs/core/bm_reach_wake/) | Experimental | Wake-on-LAN and presence |
| [`bm_reach_blobs`](libs/core/bm_reach_blobs/) | Experimental | Content-addressed asset transfer |

### Security and policy

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_asn1_x509`](libs/core/bm_asn1_x509/) | Experimental | ASN.1 DER and X.509 inspection |
| [`bm_cbor_cose`](libs/core/bm_cbor_cose/) | Experimental | CBOR and COSE messages |
| [`bm_policy_eval`](libs/core/bm_policy_eval/) | Experimental | Role and attribute access rules with explicit deny |
| [`bm_sbom_license`](libs/core/bm_sbom_license/) | Core | Pure SPDX/CycloneDX SBOM, license-policy evaluator & supply-chain pin auditor |
| [`bm_sec_scan`](libs/core/bm_sec_scan/) | Core | Pure static security rule scanner, capability-leak auditor & SARIF 2.1.0 emitter |
| [`bm_token_claims`](libs/core/bm_token_claims/) | Experimental | JWT and JWS parsing and claim checks |
| [`bm_webhook_hmac`](libs/core/bm_webhook_hmac/) | Core | Pure GitHub/Stripe/Slack webhook HMAC-SHA256, anti-replay & JWT HS256/EdDSA auth engine |

### Media, vision and codecs

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_mp4_isobmff`](libs/core/bm_mp4_isobmff/) | Experimental | MP4 and CMAF boxes, muxing and seeking |
| [`bm_mpeg_ts`](libs/core/bm_mpeg_ts/) | Experimental | MPEG transport streams |
| [`bm_dash_hls`](libs/core/bm_dash_hls/) | Experimental | DASH and HLS playlists with adaptive bitrate |
| [`bm_osc_dmx`](libs/core/bm_osc_dmx/) | Experimental | OSC, DMX512, Art-Net and sACN show control |
| [`bm_cv_edges`](libs/core/bm_cv_edges/) | Experimental | Canny edges and corner detectors |
| [`bm_cv_morph`](libs/core/bm_cv_morph/) | Experimental | Blur, median, histograms, thresholds, morphology, labelling and distance transforms |
| [`bm_cv_homography`](libs/core/bm_cv_homography/) | Experimental | Homography fitting, warping and phase correlation |
| [`bm_cv_color_hdr`](libs/core/bm_cv_color_hdr/) | Experimental | Tone mapping, CLAHE, bilateral filtering and color difference |
| [`bm_color_profile`](libs/core/bm_color_profile/) | Experimental | Color spaces, conversions, contrast and tone mapping |
| [`bm_vtracer`](libs/core/bm_vtracer/) | Experimental | Trace bitmaps into SVG and DXF |
| [`bm_gaussian_splat`](libs/core/bm_gaussian_splat/) | Experimental | Gaussian splat scenes, projection and rendering |
| [`bm_spatial_pose`](libs/core/bm_spatial_pose/) | Experimental | Camera poses, rays, triangulation and reprojection |
| [`bm_patina_pbr`](libs/core/bm_patina_pbr/) | Experimental | Tileable PBR material maps |
| [`bm_mesh_io`](libs/core/bm_mesh_io/) | Experimental | OBJ, STL, PLY and SVG import and export |
| [`bm_granular_synth`](libs/core/bm_granular_synth/) | Experimental | Granular synthesis |
| [`bm_pitch_time`](libs/core/bm_pitch_time/) | Experimental | Pitch shifting and time stretching |
| [`bm_dynamics_master`](libs/core/bm_dynamics_master/) | Core | Compression, multiband dynamics and limiting |
| [`bm_spatial_hrtf`](libs/core/bm_spatial_hrtf/) | Experimental | Binaural panning and ambisonics |

### Terminal graphics

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_term_3d`](libs/core/bm_term_3d/) | Experimental | Shaded 3D meshes in the terminal |
| [`bm_term_mesh_gen`](libs/core/bm_term_mesh_gen/) | Experimental | Procedural meshes for terminal scenes |
| [`bm_term_chart`](libs/core/bm_term_chart/) | Experimental | Braille line, candle and heatmap charts |
| [`bm_term_diff`](libs/core/bm_term_diff/) | Experimental | Minimal ANSI screen updates |
| [`bm_glyphfit_core`](libs/core/bm_glyphfit_core/) | Experimental | Match image regions to glyph shapes |
| [`bm_glyphfit_charsets`](libs/core/bm_glyphfit_charsets/) | Experimental | Eleven glyph sets, including sextants and Braille |
| [`bm_glyphfit_color`](libs/core/bm_glyphfit_color/) | Experimental | Two-color cells and palettes |
| [`bm_glyphfit_sticky`](libs/core/bm_glyphfit_sticky/) | Experimental | Reduce flicker between frames |

### Mathematics and statistics

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_linalg_dense`](libs/core/bm_linalg_dense/) | Experimental | LU, Cholesky, QR, eigenvalues and SVD |
| [`bm_sparse_csr`](libs/core/bm_sparse_csr/) | Experimental | Sparse matrices, reordering and incomplete factorization |
| [`bm_krylov_solve`](libs/core/bm_krylov_solve/) | Experimental | CG, BiCGSTAB and GMRES solvers |
| [`bm_multigrid_pde`](libs/core/bm_multigrid_pde/) | Experimental | Geometric multigrid for grid PDEs |
| [`bm_spectral_graph`](libs/core/bm_spectral_graph/) | Experimental | Graph Laplacians, partitioning and diffusion |
| [`bm_graph_algos`](libs/core/bm_graph_algos/) | Experimental | Shortest paths, components, spanning trees and flow |
| [`bm_opt_solver`](libs/core/bm_opt_solver/) | Experimental | Root finding, BFGS, Nelder-Mead and linear programs |
| [`bm_ipm_qp`](libs/core/bm_ipm_qp/) | Experimental | Interior-point quadratic programs |
| [`bm_admm_cone`](libs/core/bm_admm_cone/) | Experimental | ADMM over cones |
| [`bm_mip_bnb`](libs/core/bm_mip_bnb/) | Experimental | Mixed-integer programs with branch and bound |
| [`bm_mincost_flow`](libs/core/bm_mincost_flow/) | Experimental | Minimum-cost flow and assignment |
| [`bm_ode_sim`](libs/core/bm_ode_sim/) | Experimental | Adaptive, symplectic and stiff ODE solvers |
| [`bm_stats_prob`](libs/core/bm_stats_prob/) | Experimental | Distributions, inference, regression and bootstrap |
| [`bm_kalman_pf`](libs/core/bm_kalman_pf/) | Experimental | Unscented Kalman filters, smoothing and particle filters |
| [`bm_changepoint`](libs/core/bm_changepoint/) | Experimental | Changepoints, forecasting and conformal intervals |
| [`bm_mcmc_hmc`](libs/core/bm_mcmc_hmc/) | Experimental | Hamiltonian Monte Carlo and NUTS |
| [`bm_causal_dag`](libs/core/bm_causal_dag/) | Experimental | Causal graphs, identification and effect estimates |
| [`bm_bigint_nt`](libs/core/bm_bigint_nt/) | Experimental | Big integers and number theory |
| [`bm_poly_ntt`](libs/core/bm_poly_ntt/) | Experimental | Polynomials, NTT and secret sharing |
| [`bm_sym_diff`](libs/core/bm_sym_diff/) | Experimental | Symbolic differentiation and simplification |
| [`bm_interval_arith`](libs/core/bm_interval_arith/) | Experimental | Interval arithmetic with certified roots |
| [`bm_quant_risk`](libs/core/bm_quant_risk/) | Experimental | Option pricing, Greeks and portfolio risk |
| [`bm_ledger_double`](libs/core/bm_ledger_double/) | Experimental | Hash-chained double-entry ledger |
| [`bm_orderbook_lob`](libs/core/bm_orderbook_lob/) | Experimental | Limit order book and matching engine |
| [`bm_fix_wire`](libs/core/bm_fix_wire/) | Experimental | FIX 4.4 message framing |

### Machine learning

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_tensor_ops`](libs/core/bm_tensor_ops/) | Experimental | Float and int8 tensor operations |
| [`bm_tensor_quant`](libs/core/bm_tensor_quant/) | Experimental | Eight-bit and four-bit weight quantization |
| [`bm_attn_kv`](libs/core/bm_attn_kv/) | Experimental | Attention, rotary embeddings and KV cache |
| [`bm_lora_adapt`](libs/core/bm_lora_adapt/) | Experimental | LoRA adapters and probability calibration |
| [`bm_bpe_token`](libs/core/bm_bpe_token/) | Experimental | Byte-level BPE tokenizer and trainer |
| [`bm_vector_ann`](libs/core/bm_vector_ann/) | Experimental | Approximate nearest-neighbor search |
| [`bm_mel_vad`](libs/core/bm_mel_vad/) | Experimental | Streaming mel features and voice activity detection |

### Simulation and physical science

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_fdtd_wave`](libs/core/bm_fdtd_wave/) | Experimental | Electromagnetic waves in 2D |
| [`bm_lbm_cfd`](libs/core/bm_lbm_cfd/) | Experimental | Lattice Boltzmann fluid flow |
| [`bm_thermal_fem`](libs/core/bm_thermal_fem/) | Experimental | Finite-element heat transfer |
| [`bm_truss_fea`](libs/core/bm_truss_fea/) | Experimental | Truss and beam analysis with buckling |
| [`bm_airfoil_panel`](libs/core/bm_airfoil_panel/) | Experimental | Airfoil pressure and streamlines |
| [`bm_spice_mna`](libs/core/bm_spice_mna/) | Experimental | Circuit simulation in AC, DC and transient modes |
| [`bm_orbit_sgp4`](libs/core/bm_orbit_sgp4/) | Experimental | Satellite tracks and passes from TLE data |
| [`bm_gjk_epa`](libs/core/bm_gjk_epa/) | Experimental | Convex collision, penetration and time of impact |
| [`bm_des_sim`](libs/core/bm_des_sim/) | Experimental | Discrete-event simulation |
| [`bm_queue_net`](libs/core/bm_queue_net/) | Experimental | Queueing formulas and networks |
| [`bm_petri_net`](libs/core/bm_petri_net/) | Experimental | Stochastic Petri nets |
| [`bm_reliability_ft`](libs/core/bm_reliability_ft/) | Experimental | Fault trees, Weibull fits and availability |
| [`bm_qubit_sim`](libs/core/bm_qubit_sim/) | Experimental | Statevector circuits and OpenQASM |
| [`bm_quantum_algos`](libs/core/bm_quantum_algos/) | Experimental | Grover, phase estimation and teleportation |
| [`bm_stabilizer_qec`](libs/core/bm_stabilizer_qec/) | Experimental | Stabilizer circuits and error correction |
| [`bm_density_matrix`](libs/core/bm_density_matrix/) | Experimental | Open quantum systems and the Bloch sphere |
| [`bm_seq_align`](libs/core/bm_seq_align/) | Experimental | Sequence alignment and FM-index search |
| [`bm_phylo_tree`](libs/core/bm_phylo_tree/) | Experimental | Phylogenetic distances and trees |
| [`bm_rna_fold`](libs/core/bm_rna_fold/) | Experimental | RNA folding and base-pair probabilities |
| [`bm_protein_chem`](libs/core/bm_protein_chem/) | Experimental | Protein properties, digestion and reading frames |

### Geometry and CAD

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_halfedge_mesh`](libs/core/bm_halfedge_mesh/) | Experimental | Half-edge meshes, subdivision and smoothing |
| [`bm_delaunay_voronoi`](libs/core/bm_delaunay_voronoi/) | Experimental | Exact Delaunay triangulation and Voronoi cells |
| [`bm_csg_bsp`](libs/core/bm_csg_bsp/) | Experimental | Solid booleans with BSP trees |
| [`bm_nurbs_cad`](libs/core/bm_nurbs_cad/) | Experimental | NURBS curves and surfaces for CAD |
| [`bm_lens`](libs/core/bm_lens/) | Experimental | Photographic lenses: published prescriptions, real glasses, ray tracing, coatings and correction |
| [`bm_hex_grid`](libs/core/bm_hex_grid/) | Experimental | Hexagonal geographic grid |
| [`bm_gcode_cnc`](libs/core/bm_gcode_cnc/) | Experimental | G-code parsing and toolpath planning |

### Robotics, radio and industrial

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_pid_mpc`](libs/core/bm_pid_mpc/) | Experimental | PID, Kalman and model-predictive control |
| [`bm_lqr_dare`](libs/core/bm_lqr_dare/) | Experimental | LQR and LQG control |
| [`bm_ekf_fusion`](libs/core/bm_ekf_fusion/) | Experimental | Attitude and position fusion with GPS checks |
| [`bm_motion_traj`](libs/core/bm_motion_traj/) | Experimental | S-curve, minimum-jerk and Dubins trajectories |
| [`bm_kinematics_6dof`](libs/core/bm_kinematics_6dof/) | Experimental | Arm kinematics and inverse kinematics |
| [`bm_astar_grid`](libs/core/bm_astar_grid/) | Experimental | Grid path planning |
| [`bm_lidar_slam`](libs/core/bm_lidar_slam/) | Experimental | Scan matching, occupancy maps and pose graphs |
| [`bm_mavlink_wire`](libs/core/bm_mavlink_wire/) | Experimental | MAVLink v2 framing |
| [`bm_modbus_wire`](libs/core/bm_modbus_wire/) | Experimental | Modbus RTU and TCP framing |
| [`bm_can_bus`](libs/core/bm_can_bus/) | Experimental | CAN, CAN FD, DBC signals and ISO-TP |
| [`bm_ble_gatt`](libs/core/bm_ble_gatt/) | Experimental | Bluetooth LE advertising and GATT |
| [`bm_nmea_gnss`](libs/core/bm_nmea_gnss/) | Core | NMEA and UBX positioning messages |
| [`bm_adsb_ais`](libs/core/bm_adsb_ais/) | Experimental | Aircraft and vessel message decoding |
| [`bm_sdr_iq`](libs/core/bm_sdr_iq/) | Experimental | Complex baseband processing |
| [`bm_rf_demod`](libs/core/bm_rf_demod/) | Experimental | AM, FM, PSK, QAM and FSK demodulation |
| [`bm_rf_channel`](libs/core/bm_rf_channel/) | Experimental | Link budgets, fading and multipath |

### Compilers, logic and builds

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_cfg_ssa`](libs/core/bm_cfg_ssa/) | Experimental | Control-flow graphs, dominators and SSA |
| [`bm_ssa_opt`](libs/core/bm_ssa_opt/) | Experimental | SSA optimization passes with equivalence checks |
| [`bm_regalloc_ls`](libs/core/bm_regalloc_ls/) | Experimental | Register allocation and scheduling |
| [`bm_bytecode_jit`](libs/core/bm_bytecode_jit/) | Experimental | Metered bytecode virtual machine |
| [`bm_wasm_validate`](libs/core/bm_wasm_validate/) | Experimental | WebAssembly validator and small interpreter |
| [`bm_sat_cdcl`](libs/core/bm_sat_cdcl/) | Experimental | SAT solver with checkable proofs |
| [`bm_smt_simplex`](libs/core/bm_smt_simplex/) | Experimental | Exact linear arithmetic solver |
| [`bm_datalog_fixpoint`](libs/core/bm_datalog_fixpoint/) | Experimental | Datalog with provenance |
| [`bm_build_dag`](libs/core/bm_build_dag/) | Experimental | Content-addressed build graph |
| [`bm_workflow_fsm`](libs/core/bm_workflow_fsm/) | Experimental | Durable workflows with retries and compensation |
| [`bm_cron_sched`](libs/core/bm_cron_sched/) | Experimental | Cron expressions, jitter and maintenance windows |
| [`bm_semver_release`](libs/core/bm_semver_release/) | Experimental | SemVer 2.0 ranges, Conventional Commits parsing and release bump calculation |

## Interface

106 packages in `libs/ui`: components, editors, charts and complete workspaces.

### Components and editors

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_studio`](libs/ui/bm_studio/) | Experimental | Shared panels, headers, tabs and readouts |
| [`bm_chrome`](libs/ui/bm_chrome/) | Experimental | Window chrome, tab strips and status bars |
| [`bm_surface`](libs/ui/bm_surface/) | Core | Industrial controls, hit testing and the browser interface for portable surfaces |
| [`bm_surface_window`](libs/ui/bm_surface_window/) | Experimental | Native input and frame presentation for Blood surfaces |
| [`bm_forms`](libs/ui/bm_forms/) | Experimental | Text inputs, scrubbers, comboboxes and color picker |
| [`bm_overlay`](libs/ui/bm_overlay/) | Experimental | Menus, popovers, dialogs, drawers and tooltips |
| [`bm_toast_sheet`](libs/ui/bm_toast_sheet/) | Experimental | Stacked toasts and snapping sheets |
| [`bm_table`](libs/ui/bm_table/) | Experimental | Virtualized 100,000-row data grid and tree table |
| [`bm_table_pivot`](libs/ui/bm_table_pivot/) | Experimental | CSV import and pivot tables |
| [`bm_tree`](libs/ui/bm_tree/) | App | Virtualized 100,000-node outliner |
| [`bm_layer_tree`](libs/ui/bm_layer_tree/) | App | Layer list with folding, reordering and opacity |
| [`bm_richtext`](libs/ui/bm_richtext/) | Experimental | Virtualized 100,000-line code and log viewer |
| [`bm_rich_editor`](libs/ui/bm_rich_editor/) | Experimental | Block editor with safe HTML and Markdown export |
| [`bm_markdown`](libs/ui/bm_markdown/) | App | Streaming Markdown documents |
| [`bm_chat_stream`](libs/ui/bm_chat_stream/) | Experimental | Streaming AI conversations with reasoning and tool calls |
| [`bm_diff_viewer`](libs/ui/bm_diff_viewer/) | Experimental | Code diffs, staging and inline comments |
| [`bm_data_inspector`](libs/ui/bm_data_inspector/) | Experimental | JSON, TOML, YAML and binary inspector |
| [`bm_grid_sheet`](libs/ui/bm_grid_sheet/) | Experimental | Spreadsheet grid with formulas |
| [`bm_spreadsheet_eval`](libs/ui/bm_spreadsheet_eval/) | Experimental | Reactive formula engine |
| [`bm_calendar_gantt`](libs/ui/bm_calendar_gantt/) | Experimental | Calendars, schedules and critical paths |
| [`bm_command_palette`](libs/ui/bm_command_palette/) | Experimental | Fuzzy command palette |
| [`bm_hotkey_router`](libs/ui/bm_hotkey_router/) | Experimental | Scoped shortcuts and key sequences |
| [`bm_icon_pack`](libs/ui/bm_icon_pack/) | Experimental | 48 icons in three edge profiles |
| [`bm_light_controls`](libs/ui/bm_light_controls/) | Core | Light dials, direct manipulation and signal strips |
| [`bm_tactile_deck`](libs/ui/bm_tactile_deck/) | Experimental | Studio-instrument knobs, faders and switches |
| [`bm_kinetic_readout`](libs/ui/bm_kinetic_readout/) | Experimental | Rolling numbers with sparklines |
| [`bm_devtools`](libs/ui/bm_devtools/) | App | Element inspector, focus order and frame profiler |

### Layout, input and app state

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_layout_flex`](libs/ui/bm_layout_flex/) | Experimental | Full CSS flexbox solver |
| [`bm_layout_grid`](libs/ui/bm_layout_grid/) | Experimental | CSS grid solver with subgrid |
| [`bm_dock`](libs/ui/bm_dock/) | Core | Split-tree docking and tab strips |
| [`bm_dock_windows`](libs/ui/bm_dock_windows/) | Experimental | Docking with tear-off windows and saved layouts |
| [`bm_multiwindow`](libs/ui/bm_multiwindow/) | Experimental | Multi-monitor windows and session restore |
| [`bm_retained_ui`](libs/ui/bm_retained_ui/) | Experimental | Keyed UI tree, reconciler, focus and routing |
| [`bm_ime_input`](libs/ui/bm_ime_input/) | Experimental | IME composition, dead keys and chords |
| [`bm_gestures`](libs/ui/bm_gestures/) | Experimental | Multi-pointer gestures and momentum |
| [`bm_clipboard_dnd`](libs/ui/bm_clipboard_dnd/) | Experimental | Typed clipboard and drag and drop |
| [`bm_state_persist`](libs/ui/bm_state_persist/) | Experimental | Snapshots, write-ahead log and migrations |
| [`bm_query`](libs/ui/bm_query/) | Experimental | Data fetching, caching and optimistic updates |
| [`bm_crdt_text`](libs/ui/bm_crdt_text/) | Experimental | Collaborative text editing |

### Charts, graphs and canvases

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_charts`](libs/ui/bm_charts/) | Core | Streaming lines, candles, bars and heatmaps |
| [`bm_plot`](libs/ui/bm_plot/) | App | Scientific and statistical plots |
| [`bm_chart_3d_geo`](libs/ui/bm_chart_3d_geo/) | Experimental | Hexbins, 3D projections and choropleths |
| [`bm_chart_network`](libs/ui/bm_chart_network/) | Experimental | Force-directed and layered networks |
| [`bm_phosphor_scope`](libs/ui/bm_phosphor_scope/) | Experimental | Oscilloscope and spectral waterfall |
| [`bm_canvas_pro`](libs/ui/bm_canvas_pro/) | App | Infinite canvas with snapping and culling |
| [`bm_nodegraph`](libs/ui/bm_nodegraph/) | App | Node editor with typed ports and undo |
| [`bm_flow_canvas`](libs/ui/bm_flow_canvas/) | Experimental | Layered graphs and swimlane timelines |
| [`bm_shader_graph`](libs/ui/bm_shader_graph/) | Experimental | Visual shader graph that writes WGSL and Metal |
| [`bm_agent_canvas`](libs/ui/bm_agent_canvas/) | Experimental | Agent workflows, traces and costs |
| [`bm_svg_dom`](libs/ui/bm_svg_dom/) | Experimental | SVG path and document parser |
| [`bm_cad_constraints`](libs/ui/bm_cad_constraints/) | Experimental | 2D sketch constraint solver |

### Motion and visual effects

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_timeline`](libs/ui/bm_timeline/) | App | Keyframes, easing curves and clips |
| [`bm_motion_machine`](libs/ui/bm_motion_machine/) | Experimental | Interactive animation state machines |
| [`bm_motion_choreo`](libs/ui/bm_motion_choreo/) | Experimental | Animate moving destinations, shared controls, waves and local clocks |
| [`bm_surface_motion`](libs/ui/bm_surface_motion/) | Experimental | Draw and pick live controls on tilted layers and moving windows |
| [`bm_path_dial`](libs/ui/bm_path_dial/) | Core | Drag a control around a closed path through crossings and full turns |
| [`bm_scale_motion`](libs/ui/bm_scale_motion/) | App | Continuous navigation from terrain to individual objects |
| [`bm_threshold`](libs/ui/bm_threshold/) | Experimental | Registered terrain, streets, architecture and door details |
| [`bm_daybreak`](libs/ui/bm_daybreak/) | Experimental | Lift measured terrain contours into light and sound controls |
| [`bm_surface_audio`](libs/ui/bm_surface_audio/) | Experimental | Play a surface's stereo output through a native audio device |
| [`bm_motion_desk`](libs/ui/bm_motion_desk/) | Experimental | Edit paths and pass a live player between windows |
| [`bm_motion_window`](libs/ui/bm_motion_window/) | Experimental | Open Motion Desk in a native application window |
| [`bm_sacred`](libs/ui/bm_sacred/) | Experimental | Play geometric figures and record gestures that bend time |
| [`bm_kinetic_type`](libs/ui/bm_kinetic_type/) | Experimental | Animated typography |
| [`bm_optical_stage`](libs/ui/bm_optical_stage/) | Experimental | 3D stage, orbital camera and picking |
| [`bm_lumen_hud`](libs/ui/bm_lumen_hud/) | Experimental | Glass HUD and anchored callouts |
| [`bm_filament_fx`](libs/ui/bm_filament_fx/) | Experimental | Light filaments, sparks and conduits |
| [`bm_surface_fx`](libs/ui/bm_surface_fx/) | Experimental | Surface materials, sheen and transitions |
| [`bm_visual_craft`](libs/ui/bm_visual_craft/) | App | Procedural art studies and image comparison |
| [`bm_color_harmony`](libs/ui/bm_color_harmony/) | Experimental | Color harmonies, contrast fixes and vision simulation |
| [`bm_tactile_audio`](libs/ui/bm_tactile_audio/) | Experimental | Procedural sounds for controls |

### Spatial, field and engineering views

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_spatial_console`](libs/ui/bm_spatial_console/) | App | UI panels in 3D: picking, camera rig and cross-panel events |
| [`bm_security_console_app`](libs/ui/bm_security_console_app/) | App | Five-panel security operator workstation |
| [`bm_agent_control`](libs/ui/bm_agent_control/) | Core | Control registry and command protocol for agents |
| [`bm_iso_blueprint`](libs/ui/bm_iso_blueprint/) | App | Isometric technical drawings and exploded views |
| [`bm_blueprint_audit`](libs/ui/bm_blueprint_audit/) | Experimental | Assembly checks and print sheets |
| [`bm_blueprint_view`](libs/ui/bm_blueprint_view/) | App | Place devices in an exploded building |
| [`bm_light_table`](libs/ui/bm_light_table/) | Experimental | Browse drawing sets and inspect aligned images with a magnifier |
| [`bm_blueprint_desk`](libs/ui/bm_blueprint_desk/) | Experimental | Edit measured floor plans, orbit an assembly and walk between saved views |
| [`bm_galaxy_view`](libs/ui/bm_galaxy_view/) | Experimental | Stellar maps, relay routes, exoplanet orbits and radius comparisons |
| [`bm_coast_view`](libs/ui/bm_coast_view/) | Experimental | Coastal relief, linked profiles and satellite comparisons in plan and 3D |
| [`bm_cartography_view`](libs/ui/bm_cartography_view/) | Experimental | Interactive streets, regional survey plans, tile inspection and guided tours |
| [`bm_survey_view`](libs/ui/bm_survey_view/) | Experimental | Terrain, imagery, point cloud sections and survey control for native and browser hosts |
| [`bm_globe_view`](libs/ui/bm_globe_view/) | Experimental | Interactive Earth, route profiles, tours and printable map plates |
| [`bm_history_view`](libs/ui/bm_history_view/) | Experimental | Inspect equipment and play through registered plan revisions |
| [`bm_schematic`](libs/ui/bm_schematic/) | App | Sections, leaders and motion for engineering drawings |
| [`bm_schematic_view`](libs/ui/bm_schematic_view/) | App | Interactive assembly drawings, motion studies and orbit paths |
| [`bm_strata`](libs/ui/bm_strata/) | App | Geometry for interactive terrain plates |
| [`bm_relief`](libs/ui/bm_relief/) | App | Rasterize terrain, cut faces and marks with a shared camera and depth buffer |
| [`bm_strata_view`](libs/ui/bm_strata_view/) | App | Orbit a survey, follow equipment and print spatial sections |
| [`bm_section_view`](libs/ui/bm_section_view/) | App | Terrain, path and point-cloud sections |
| [`bm_point_view`](libs/ui/bm_point_view/) | App | Point-cloud drawing and picking |
| [`bm_workspace`](libs/ui/bm_workspace/) | App | Shared native and browser project editor for plans, flights, recordings, trails and tunnel sections |
| [`bm_field_studies`](libs/ui/bm_field_studies/) | App | Shared views for the Field Studies app |
| [`bm_history_studio`](libs/ui/bm_history_studio/) | App | Survey imports, guided comparisons and exports for native and browser hosts |
| [`bm_field_recorder`](libs/ui/bm_field_recorder/) | Experimental | Survey playback and recorder controls |
| [`bm_field_signals`](libs/ui/bm_field_signals/) | App | Radar, terrain, gauge and interval views |
| [`bm_riser`](libs/ui/bm_riser/) | App | Building network risers and isolation studies |
| [`bm_lineage`](libs/ui/bm_lineage/) | App | Dependency reachability and shortest paths |
| [`bm_folio`](libs/ui/bm_folio/) | Core | Print layout with PNG and PDF output |
| [`bm_instruments`](libs/ui/bm_instruments/) | Core | Signal and timetable instruments |
| [`bm_interchange`](libs/ui/bm_interchange/) | App | Transit maps, sections and journey sheets |
| [`bm_route_trace`](libs/ui/bm_route_trace/) | Core | Draggable route strip with time and distance |
| [`bm_umbra`](libs/ui/bm_umbra/) | App | Audio-reactive optics and spectral instruments |
| [`bm_dark_survey`](libs/ui/bm_dark_survey/) | App | Laser survey of a dark hall for LiDAR Scan |
| [`bm_night_receiver`](libs/ui/bm_night_receiver/) | App | Waterfall, dial and sound of Night Receiver |

## Graphics

85 packages in `libs/gpu`: Metal, shaders, type, materials, 3D and simulation.

### GPU foundations

| Package | Tier | What it does |
| --- | --- | --- |
| [`metal`](libs/gpu/metal/) | Core | Typed Metal bindings for compute, raster and shared surfaces |
| [`bm_gpu`](libs/gpu/bm_gpu/) | Core | Reusable compute surfaces and staging buffers |
| [`bm_platform_gpu`](libs/gpu/bm_platform_gpu/) | Experimental | Cross-platform backend contract and shader validation |
| [`bm_wgsl`](libs/gpu/bm_wgsl/) | Experimental | Nine UI shaders from one WGSL source |
| [`bm_gpu_plan`](libs/gpu/bm_gpu_plan/) | Experimental | WebGPU passes, buffers and HDR post processing described as data |
| [`bm_graph_passes`](libs/gpu/bm_graph_passes/) | Experimental | Which GPU passes of a node graph are due after a change |
| [`bm_drape`](libs/gpu/bm_drape/) | Experimental | Cut, sewn and draped cloth on the GPU, printed as dots |
| [`bm_tube`](libs/gpu/bm_tube/) | Experimental | Walls of picture tubes, and the light they throw, for shaders |
| [`bm_fracture`](libs/gpu/bm_fracture/) | Experimental | A shell broken into plates that lift off and return, for shaders |
| [`bm_corridor`](libs/gpu/bm_corridor/) | Experimental | A ribbed corridor that bends out of sight and tightens, for shaders |
| [`bm_petal`](libs/gpu/bm_petal/) | Experimental | Petals, leaves, light through them, and flower heads that do not cross, for shaders |
| [`bm_burn`](libs/gpu/bm_burn/) | Experimental | A fire front through any solid, and the heat, char, cracks and ash it leaves, for shaders |
| [`bm_hand`](libs/gpu/bm_hand/) | Experimental | A hand with bones, poses and an age, with skin for shaders |
| [`bm_treeline`](libs/gpu/bm_treeline/) | Experimental | Pines on a far shore as stored silhouettes, for shaders |
| [`bm_iris`](libs/gpu/bm_iris/) | Experimental | The fibres of an iris as a stored picture, for shaders |
| [`bm_plumage`](libs/gpu/bm_plumage/) | Experimental | Feathered wings: where each feather sits for a pose, and what one looks like, for shaders |
| [`bm_ferrofluid`](libs/gpu/bm_ferrofluid/) | Experimental | Magnetic liquid: a field of spikes that rise, bend and meet, for shaders |
| [`bm_discharge`](libs/gpu/bm_discharge/) | Experimental | Branching discharge that grows from a field, in the air or over a surface: lightning, nerves, roots |
| [`bm_rainfall`](libs/gpu/bm_rainfall/) | Experimental | Rain on a clock that can stop and run back, with drops as lenses and rings on water, for shaders |
| [`bm_ripples`](libs/gpu/bm_ripples/) | Experimental | Standing rings in a shaken basin and single rings that cross it, for shaders |
| [`bm_vessel`](libs/gpu/bm_vessel/) | Experimental | Liquid levels, slosh and drops in a turned glass, for shaders |
| [`bm_ui_draw`](libs/gpu/bm_ui_draw/) | Core | The main UI renderer: panels, shadows, strokes and glyphs |
| [`bm_panel_raster`](libs/gpu/bm_panel_raster/) | Experimental | Offscreen panel drawing with dirty-tile tracking |
| [`bm_render_graph`](libs/gpu/bm_render_graph/) | Experimental | Frame graph with barriers, culling and aliasing |
| [`bm_atlas_pack`](libs/gpu/bm_atlas_pack/) | Experimental | Texture atlas packing and uploads |
| [`bm_canvas`](libs/gpu/bm_canvas/) | Experimental | Gauges, meters and scopes for native UI |
| [`bm_glass`](libs/gpu/bm_glass/) | Experimental | Panels and overlays for native windows |
| [`bm_export`](libs/gpu/bm_export/) | Experimental | MP4 video export and soak tests |

### Type and vector drawing

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_font`](libs/gpu/bm_font/) | Core | TrueType and WOFF2 loading, shaping and rasterizing |
| [`bm_type`](libs/gpu/bm_type/) | Core | GPU signed-distance type in six materials |
| [`bm_text_shaper`](libs/gpu/bm_text_shaper/) | Experimental | Grapheme clusters, line breaks and glyph caching |
| [`bm_text_gpu`](libs/gpu/bm_text_gpu/) | Core | Shaped text rendering for Metal and WGSL |
| [`bm_typeset`](libs/gpu/bm_typeset/) | Experimental | Styled paragraphs with bidirectional text |
| [`bm_sdf_font_fx`](libs/gpu/bm_sdf_font_fx/) | Experimental | Bevels, glows and metallic lettering |
| [`bm_vector`](libs/gpu/bm_vector/) | Experimental | Paths, strokes, gradients and triangulation |
| [`bm_vector_path`](libs/gpu/bm_vector_path/) | Experimental | Path booleans, offsets and flattening |

### Light, materials and post-processing

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_optics`](libs/gpu/bm_optics/) | App | Refraction, dispersion and liquid glass |
| [`bm_caustics`](libs/gpu/bm_caustics/) | Core | Animated light field for native and web |
| [`bm_light_metal`](libs/gpu/bm_light_metal/) | Experimental | Native surface for caustics and light controls |
| [`bm_optical_lut`](libs/gpu/bm_optical_lut/) | App | Spectral, blackbody, thin-film and blue-noise tables |
| [`bm_materials`](libs/gpu/bm_materials/) | Experimental | Seven tileable PBR materials |
| [`bm_procedural_tex`](libs/gpu/bm_procedural_tex/) | Experimental | Procedural texture baker. Replaced by bm_materials |
| [`bm_looks`](libs/gpu/bm_looks/) | Experimental | HDR, ASCII, dither, CRT and LED looks |
| [`bm_postfx`](libs/gpu/bm_postfx/) | Experimental | Bloom, tone mapping, grading and film effects |
| [`bm_grade`](libs/gpu/bm_grade/) | Experimental | A colour grade from scene light to a film print, with its shader and CDL files |
| [`bm_color_lut`](libs/gpu/bm_color_lut/) | Experimental | Color lookup tables and CDL grading |
| [`bm_compositor_nodes`](libs/gpu/bm_compositor_nodes/) | Experimental | Node compositor with keying and mattes |
| [`bm_video_surface`](libs/gpu/bm_video_surface/) | Core | Video color conversion and multiview |
| [`bm_video_scopes`](libs/gpu/bm_video_scopes/) | Experimental | Waveform, parade and vectorscope |
| [`bm_optical_flow`](libs/gpu/bm_optical_flow/) | Experimental | Motion tracking and stabilization |
| [`bm_lighting`](libs/gpu/bm_lighting/) | Experimental | 2D shadows and volumetric beams |
| [`bm_soft_shadows`](libs/gpu/bm_soft_shadows/) | Experimental | Cascaded soft shadows |
| [`bm_gi_probes`](libs/gpu/bm_gi_probes/) | Experimental | Diffuse light probes |
| [`bm_voxel_gi`](libs/gpu/bm_voxel_gi/) | Experimental | Voxel raycasting and global illumination |
| [`bm_pathtrace`](libs/gpu/bm_pathtrace/) | Experimental | Progressive path tracer |

### 3D scenes and geometry

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_scene`](libs/gpu/bm_scene/) | Experimental | Raymarching shader prelude and camera |
| [`bm_scene3d`](libs/gpu/bm_scene3d/) | Core | 3D math, cameras and flight instruments |
| [`bm_scene3d_gltf`](libs/gpu/bm_scene3d_gltf/) | Experimental | glTF and GLB scenes |
| [`bm_camera_rig`](libs/gpu/bm_camera_rig/) | Experimental | Orbit, fly, follow and rail cameras |
| [`bm_mesh_ops`](libs/gpu/bm_mesh_ops/) | Experimental | Subdivision, smoothing and decimation |
| [`bm_lod_mesh`](libs/gpu/bm_lod_mesh/) | Experimental | Level-of-detail chains |
| [`bm_bvh_accel`](libs/gpu/bm_bvh_accel/) | Experimental | Bounding-volume hierarchy for ray queries |
| [`bm_csg_solid`](libs/gpu/bm_csg_solid/) | Experimental | Solid booleans on meshes. Replaced by bm_csg_bsp |
| [`bm_sdf3d`](libs/gpu/bm_sdf3d/) | Experimental | Signed-distance modeling and raymarching |
| [`bm_spline_mesh`](libs/gpu/bm_spline_mesh/) | Experimental | Tubes, ribbons, swept profiles, torus knots and wire spheres |
| [`bm_field_ops`](libs/gpu/bm_field_ops/) | Experimental | Jump-flood distance fields, normals and pixel sorting |
| [`bm_navmesh`](libs/gpu/bm_navmesh/) | Experimental | Navigation meshes and path smoothing |
| [`bm_decals`](libs/gpu/bm_decals/) | Experimental | Projected decals |
| [`bm_rig_ik`](libs/gpu/bm_rig_ik/) | Experimental | Skeletons and inverse kinematics |
| [`bm_avatar_director`](libs/gpu/bm_avatar_director/) | Experimental | Facial expression, lip sync and gaze |
| [`bm_lsystem`](libs/gpu/bm_lsystem/) | Experimental | Procedural plants and structures |

### Simulation and effects

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_physics`](libs/gpu/bm_physics/) | Experimental | Multi-pass GPU field solver |
| [`bm_xpbd`](libs/gpu/bm_xpbd/) | Experimental | Cloth, rope and soft bodies |
| [`bm_cloth_hair`](libs/gpu/bm_cloth_hair/) | Experimental | Hair simulation and shading |
| [`bm_marbling`](libs/core/bm_marbling/) | Experimental | Paper marbling with exact ink outlines |
| [`bm_fluid_fx`](libs/gpu/bm_fluid_fx/) | Experimental | 2D fluids with vorticity |
| [`bm_fluid_3d`](libs/gpu/bm_fluid_3d/) | Experimental | 3D smoke |
| [`bm_water_fft`](libs/gpu/bm_water_fft/) | Experimental | FFT ocean and foam |
| [`bm_reaction_fx`](libs/gpu/bm_reaction_fx/) | Experimental | Reaction-diffusion and cellular growth |
| [`bm_terrain_erosion`](libs/gpu/bm_terrain_erosion/) | Experimental | Hydraulic and thermal erosion |
| [`bm_sky_atmos`](libs/gpu/bm_sky_atmos/) | Experimental | Physical sky and aerial fog |
| [`bm_volumetrics`](libs/gpu/bm_volumetrics/) | Experimental | Clouds and light shafts |
| [`bm_particles_gpu`](libs/gpu/bm_particles_gpu/) | Experimental | Particles, force fields and ribbons |
| [`bm_vfx`](libs/gpu/bm_vfx/) | Experimental | Embers, frost, shatter and swarm effects |
| [`bm_stage_fx`](libs/gpu/bm_stage_fx/) | Experimental | Presentation zooms, pointer trails and skies |

## Audio

29 packages in `libs/audio`: capture, processing, metering and synthesis.

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_audio`](libs/audio/bm_audio/) | Experimental | Spectrum envelopes for audio-reactive visuals |
| [`bm_audio_io`](libs/audio/bm_audio_io/) | Core | WAV, AIFF, FLAC and compressed-audio probing |
| [`bm_audio_codec_pcm`](libs/audio/bm_audio_codec_pcm/) | Experimental | Broadcast WAV, RF64, ADPCM and lossless coding |
| [`bm_audio_input`](libs/audio/bm_audio_input/) | Experimental | Capture engine with ring buffer and drift correction |
| [`bm_audio_graph`](libs/audio/bm_audio_graph/) | Experimental | Audio processing graph |
| [`bm_audio_dsp_pro`](libs/audio/bm_audio_dsp_pro/) | Core | EQ, compression, limiting and onset detection |
| [`bm_sound_look`](libs/audio/bm_sound_look/) | Core | Draws a whole sound, what an ear would notice between two versions, and how one sits among others |
| [`bm_audio_meter`](libs/audio/bm_audio_meter/) | Core | Loudness, true peak and stereo metering |
| [`bm_audio_denoise`](libs/audio/bm_audio_denoise/) | Experimental | Noise reduction, de-essing and click removal |
| [`bm_audio_reverb`](libs/audio/bm_audio_reverb/) | Experimental | Feedback-delay-network reverb |
| [`bm_audio_vqe`](libs/audio/bm_audio_vqe/) | Experimental | Echo cancellation, beamforming and voice enhancement |
| [`bm_audio_spectral`](libs/audio/bm_audio_spectral/) | Experimental | Mel features, pitch and formants |
| [`bm_audio_ab_compare`](libs/audio/bm_audio_ab_compare/) | Experimental | Objective A/B quality tests |
| [`bm_audio_capture_ui`](libs/audio/bm_audio_capture_ui/) | Experimental | Models for capture and mastering screens |
| [`bm_synth_dsp`](libs/audio/bm_synth_dsp/) | Experimental | Polyphonic synthesizer and FFT |
| [`bm_midi_seq`](libs/audio/bm_midi_seq/) | Experimental | MIDI sequencing and arpeggios |
| [`bm_spatial_audio`](libs/audio/bm_spatial_audio/) | Experimental | Binaural audio and room acoustics |
| [`bm_sound`](libs/audio/bm_sound/) | Experimental | Procedural soundtrack synthesis |
| [`bm_sound_target`](libs/audio/bm_sound_target/) | Experimental | What a sound should be, written before it is made, and where a sound misses it |
| [`bm_place`](libs/audio/bm_place/) | Experimental | One description of a room for every sound: size, materials, where players and listener are; echoes, tail and what comes through a wall |
| [`bm_players`](libs/audio/bm_players/) | Experimental | Plays a written tune as one person would: linked timing, scoops, late vibrato and breath, with a whistle to play it on |
| [`bm_spiral_music`](libs/audio/bm_spiral_music/) | Experimental | Two endless pieces for a turning steel spiral: one always falls, one always climbs |
| [`bm_sound_maker`](libs/audio/bm_sound_maker/) | Experimental | Makes a sound from a short text of layers: voices, tones, noise, struck and bowed metal, drums and grains |
| [`bm_sound_blind`](libs/audio/bm_sound_blind/) | Experimental | Pictures, numbers and questions for a reader who must not know what a sound is |
| [`bm_sound_recipe`](libs/audio/bm_sound_recipe/) | Experimental | Short text recipes of edits to a sound: EQ, dynamics, repair, fades, layers and reverb |
| [`bm_drone`](libs/audio/bm_drone/) | Experimental | Dark ambient soundscapes |
| [`bm_voice_fx`](libs/audio/bm_voice_fx/) | Experimental | Formants, intercoms, tape and Morse |
| [`bm_made_voice`](libs/audio/bm_made_voice/) | Experimental | A synthetic voice that reads digits |
| [`bm_ui_cues`](libs/audio/bm_ui_cues/) | Experimental | Short interface sounds |

## Instruments

17 packages in `libs/instruments`: physical-looking controls and displays.

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_controls`](libs/instruments/bm_controls/) | Experimental | Sculpted keycaps, guards, encoders and faders |
| [`bm_tactile`](libs/instruments/bm_tactile/) | Experimental | Dials, VU meters, tape reels and toggles |
| [`bm_patchbay`](libs/instruments/bm_patchbay/) | Experimental | Patch cables, jacks and signal routing |
| [`bm_splitflap`](libs/instruments/bm_splitflap/) | Experimental | Split-flap board, VFD and Nixie displays |
| [`bm_stripchart`](libs/instruments/bm_stripchart/) | Experimental | Chart recorder and Nixie bank |
| [`bm_terminal`](libs/instruments/bm_terminal/) | Experimental | CRT terminal, front panel and modem |
| [`bm_tilering`](libs/instruments/bm_tilering/) | Experimental | Curved ring of CRT monitors |
| [`bm_wm`](libs/instruments/bm_wm/) | Experimental | Spatial window manager |
| [`bm_lidar`](libs/instruments/bm_lidar/) | Experimental | 65,536-point LiDAR renderer |
| [`bm_site_scan`](libs/instruments/bm_site_scan/) | Experimental | Panoramic laser scanner and change between two sweeps |
| [`bm_short_wave`](libs/instruments/bm_short_wave/) | Experimental | A night on short wave: stations, receiver, waterfall and I/Q recordings |
| [`bm_bathysphere`](libs/instruments/bm_bathysphere/) | Experimental | Brass dials, pressure gauges and sonar |
| [`bm_camcorder`](libs/instruments/bm_camcorder/) | Experimental | Handheld camera motion and night vision |
| [`bm_footage`](libs/instruments/bm_footage/) | Experimental | Bodycam, CCTV, thermal and broadcast optics |
| [`bm_dossier`](libs/instruments/bm_dossier/) | Experimental | Microfiche, paper and UV inspection |
| [`bm_entity`](libs/instruments/bm_entity/) | Experimental | Multi-sensor sprite actors |
| [`bm_episode`](libs/instruments/bm_episode/) | Experimental | Story-beat director for interactive episodes |

## Maps

35 packages in `libs/maps`: coordinates, terrain, surveys, transit and point clouds.

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_geo`](libs/maps/bm_geo/) | Core | Datums, projections, geoid heights and LAS records |
| [`bm_exoplanets`](libs/maps/bm_exoplanets/) | Experimental | Import planet catalogs, transform sky coordinates and solve Kepler orbits |
| [`bm_coast`](libs/maps/bm_coast/) | Experimental | Metric DEMs, survey sections and registered optical bands |
| [`bm_tile_source`](libs/maps/bm_tile_source/) | Experimental | Bounded PMTiles reads, tile addresses, metadata and exact byte exports |
| [`bm_tile_host`](libs/maps/bm_tile_host/) | Experimental | Native byte ranges and optional AVIF decoding for PMTiles readers |
| [`bm_cartography`](libs/maps/bm_cartography/) | Experimental | Vector and raster maps, walking routes, WGS 84 measurements and GeoJSON editing |
| [`bm_survey_control`](libs/maps/bm_survey_control/) | Experimental | Observations, coordinate epochs, NOAA geoid models and elevation checks |
| [`bm_survey_map`](libs/maps/bm_survey_map/) | Experimental | Georeferenced rasters, laser sections, field notes and imagery profiles |
| [`bm_globe`](libs/maps/bm_globe/) | Experimental | Rolled orthographic cameras, gazetteers, ETOPO heights and great-circle sections |
| [`bm_map_tiles`](libs/maps/bm_map_tiles/) | Experimental | PMTiles archives, tile math and caching |
| [`bm_map_vector`](libs/maps/bm_map_vector/) | Experimental | Vector tiles and street routing |
| [`bm_map_topo`](libs/maps/bm_map_topo/) | Experimental | Terrain profiles, sightlines, hillshade and contours |
| [`bm_geotiff`](libs/maps/bm_geotiff/) | Core | GeoTIFF windows for heights, imagery and change bands |
| [`bm_map_city`](libs/maps/bm_map_city/) | App | Building footprints and city views |
| [`bm_map_plans`](libs/maps/bm_map_plans/) | Core | Calibrated plans, fixtures and sections |
| [`bm_blueprint`](libs/maps/bm_blueprint/) | Core | Registered drawings, storeys and equipment |
| [`bm_plan_editor`](libs/maps/bm_plan_editor/) | Experimental | Trace and calibrate floor plans, place devices and undo edits |
| [`bm_plan_exchange`](libs/maps/bm_plan_exchange/) | Experimental | Read PDF, DXF, SVG and scanned plans and export measured linework |
| [`bm_map_time`](libs/maps/bm_map_time/) | Experimental | Survey history and terrain change |
| [`bm_survey_pair`](libs/maps/bm_survey_pair/) | Experimental | Register and compare dated elevations and colour imagery |
| [`bm_plan_history`](libs/maps/bm_plan_history/) | Experimental | Compare storeys, equipment and linework across dated drawings |
| [`bm_map_signals`](libs/maps/bm_map_signals/) | Core | Station series, LiDAR and radar geometry |
| [`bm_field_data`](libs/maps/bm_field_data/) | App | Radar volumes and station observations |
| [`bm_laz`](libs/maps/bm_laz/) | Core | Stream LASzip records and decode COPC nodes |
| [`bm_point_cloud`](libs/maps/bm_point_cloud/) | Core | LAS and LAZ sampling, selection and export |
| [`bm_cloud_section`](libs/maps/bm_cloud_section/) | App | Cross sections through point clouds |
| [`bm_route_profile`](libs/maps/bm_route_profile/) | App | GPX and GeoJSON routes with elevation |
| [`bm_timetable`](libs/maps/bm_timetable/) | Core | Transit schedules, paths and clocks |
| [`bm_drift`](libs/maps/bm_drift/) | App | Compare geographic tracks over time |
| [`bm_swarm`](libs/maps/bm_swarm/) | App | Sections and depth distributions of point events |
| [`bm_recording`](libs/maps/bm_recording/) | Core | Field recordings for capture and playback |
| [`bm_project`](libs/maps/bm_project/) | App | Portable field projects and review archives |
| [`bm_map_workspace`](libs/maps/bm_map_workspace/) | App | Ordered layers, visibility and picking |
| [`bm_map_galaxy`](libs/maps/bm_map_galaxy/) | Experimental | 100,000-star galaxy |
| [`bm_site_survey`](libs/maps/bm_site_survey/) | App | Ties terrain heights, an orthophoto and laser returns to a registered plan |

## Cinema

9 packages in `libs/cinema`: film and motion design written as code.

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_cinema_core`](libs/cinema/bm_cinema_core/) | Experimental | Frame-exact timelines, timecode and transitions |
| [`bm_film_timeline`](libs/cinema/bm_film_timeline/) | Experimental | Film editing timeline with EDL and OTIO |
| [`bm_flash_check`](libs/cinema/bm_flash_check/) | Core | Finds large flashing areas in moving pictures |
| [`bm_motion_script`](libs/cinema/bm_motion_script/) | Experimental | Shot scripts with camera moves and titles |
| [`bm_code_video`](libs/cinema/bm_code_video/) | Experimental | Storyboards in code with preflight checks |
| [`bm_scene_dsl`](libs/cinema/bm_scene_dsl/) | Experimental | 3D scenes, lighting and shot checks |
| [`bm_motion_spring`](libs/cinema/bm_motion_spring/) | Experimental | Springs, splines, stagger and camera shake |
| [`bm_frame_render`](libs/cinema/bm_frame_render/) | Experimental | Deterministic video frame renderer |
| [`bm_subtitle_caption`](libs/cinema/bm_subtitle_caption/) | Experimental | SRT and VTT captions with word timing |

## Magic Page

5 packages in `libs/magic`: the kinetic console and its building blocks.

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_magic_motion`](libs/magic/bm_magic_motion/) | Experimental | Boot, wavefront, fling and focus motion |
| [`bm_magic_instruments`](libs/magic/bm_magic_instruments/) | Experimental | Rings, tracks, irises and swarms |
| [`bm_magic_looks`](libs/magic/bm_magic_looks/) | Experimental | Skins, halftones, dot type and tilts |
| [`bm_magic_map`](libs/magic/bm_magic_map/) | Experimental | Procedural island and feed wall |
| [`bm_magic_world`](libs/magic/bm_magic_world/) | Experimental | World files and data for the console pages |

## Integration and tools

56 packages in `libs/ffi` and `tools`: host bridges, generators and checks.

### Host integration

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_gpui_bridge`](libs/ffi/bm_gpui_bridge/) | Core | GPUI protocol v6: swapchain, panel table and event rings |
| [`bm_plugin_wasm`](libs/ffi/bm_plugin_wasm/) | Experimental | Host contract for sandboxed WebAssembly plugins |

### Developer tools

| Package | Tier | What it does |
| --- | --- | --- |
| [`bm_cabi`](tools/bm_cabi/) | Tool | C ABI v4 with ten live Metal widgets, used by the Rust crate |
| [`bm_cli_scaffold`](tools/bm_cli_scaffold/) | Tool | Generate a desktop, GPUI or web starter |
| [`bm_starter_pack`](tools/bm_starter_pack/) | Tool | Build the downloadable starter archives |
| [`bm_browser_check`](tools/bm_browser_check/) | Tool | Check shared browser views before shipping |
| [`bm_sound_cli`](tools/bm_sound_cli/) | Tool | Make a sound from text, hold it against a target, and see what an ear would notice |
| [`bm_spiral_music_cli`](tools/bm_spiral_music_cli/) | Tool | Write one round of the spiral's music as a WAV file |
| [`bm_visual_craft_cli`](tools/bm_visual_craft_cli/) | Tool | Check shader names and art-study scores from the command line |
| [`bm_task`](tools/bm_task/) | Tool | Runs our saved commands, so people, agents and GitHub all run the same ones |
| [`bm_capture`](tools/bm_capture/) | Tool | Film a Visual Craft study from its page, with every frame checked and counted |
| [`bm_catalog`](tools/bm_catalog/) | Tool | Builds the catalog, README tables and gallery, and picks packages to test |
| [`bm_pages_check`](tools/bm_pages_check/) | Tool | Check published studio pages and assets against the current checkout |
| [`bm_storybook_codegen`](tools/bm_storybook_codegen/) | Tool | Build or check the Storybook catalog |
| [`bm_docgen_cli`](tools/bm_docgen_cli/) | Tool | Build or check the API reference |
| [`bm_wgsl_codegen`](tools/bm_wgsl_codegen/) | Tool | Compile WGSL to Metal, SPIR-V and HLSL |
| [`bm_benchmark`](tools/bm_benchmark/) | Tool | Shared workloads for native and WASM comparisons |
| [`bm_measure`](tools/bm_measure/) | Tool | Native timing runner for those workloads |
| [`bm_wasm_build`](tools/bm_wasm_build/) | Tool | Build the browser modules listed in `catalog/wasm.txt` and check that they are current and need no imports |
| [`bm_study_data`](tools/bm_study_data/) | Tool | Compile public datasets into small archives |
| [`bm_planet_data`](tools/bm_planet_data/) | Tool | Verify and pack a NASA Exoplanet Archive snapshot |
| [`bm_overview_data`](tools/bm_overview_data/) | Tool | Compute the overview that Audio Master shows before its piece is ready |
| [`bm_coast_data`](tools/bm_coast_data/) | Tool | Verify and align NOAA elevation and Sentinel-2 data for Kauai |
| [`bm_threshold_data`](tools/bm_threshold_data/) | Tool | Register USGS terrain and community street geometry at the Grand Canyon depot |
| [`bm_history_data`](tools/bm_history_data/) | Tool | Rebuild and verify USGS elevation and Sentinel imagery from public archives |
| [`bm_wasm_opt`](tools/bm_wasm_opt/) | Tool | Optimize and shrink freestanding WebAssembly modules in pure Blood |
| [`bm_fallow`](tools/bm_fallow/) | Tool | Audit Blood packages for capability leaks, unused dependencies and 0.0.26 hazards |
| [`bm_fleet_report`](tools/bm_fleet_report/) | Tool | Industrial cross-repo Blood fleet health, SBOM, SLO & micro-HUD cockpit CLI |
| [`bm_agent_preflight`](tools/bm_agent_preflight/) | Tool | Run cross-repo Blood guardrail, WASM zero-import and perf-budget preflights |
| [`bm_bench_gate`](tools/bm_bench_gate/) | Tool | Run statistical microbenchmarks with regression budget gates |
| [`bm_repo_pulse`](tools/bm_repo_pulse/) | Tool | Compute workspace dependency graphs, blast radii and minimal test commands |
| [`bm_agent_doctor`](tools/bm_agent_doctor/) | Tool | Diagnose Blood toolchains, cache floors, starter packs and workspace health |
| [`bm_session_replay`](tools/bm_session_replay/) | Tool | Replay agent and build TSV session logs as ASCII and SVG flamegraphs with regression-budget diff gating |
| [`bm_patch_cli`](tools/bm_patch_cli/) | Tool | Diff files with Myers or Patience, apply unified patches and sync binary rsync deltas |
| [`bm_route_check`](tools/bm_route_check/) | Tool | Audit .gitignore files and monorepo path-route manifests for unrouted or shadowed rules |
| [`bm_cron_sim`](tools/bm_cron_sim/) | Tool | Simulate cron and systemd schedules, quiet windows, jitter and fleet collisions |
| [`bm_asset_tag_cli`](tools/bm_asset_tag_cli/) | Tool | Generate industrial QR v1-v6, Code128-B and hardware asset-tag plates in ASCII, SVG and PPM |
| [`bm_release_plan`](tools/bm_release_plan/) | Tool | Plan SemVer releases, lint Conventional Commits and solve dependency version ranges |
| [`bm_env_audit`](tools/bm_env_audit/) | Tool | Audit layered TOML and .env configs for schema errors, secret exposures and drift |
| [`bm_wire_inspect`](tools/bm_wire_inspect/) | Tool | Dissect BMX1 binary wire frames, verify CRC32C and simulate priority-mux backpressure |
| [`bm_hud_demo`](tools/bm_hud_demo/) | Tool | Render industrial terminal micro-graphics telemetry cockpits from metrics or profiles |
| [`bm_log_sieve`](tools/bm_log_sieve/) | Tool | Industrial log-sieve CLI for clustering errors, Z-score burst detection & SHA-256 secret redaction |
| [`bm_workflow_run`](tools/bm_workflow_run/) | Tool | Validate, plan and simulate declarative agent DAG workflows with SHA-256 receipt ledgers |
| [`bm_sbom_audit`](tools/bm_sbom_audit/) | Tool | Industrial SBOM, SPDX license-policy & package.lock pin-drift auditor CLI |
| [`bm_otel_slo`](tools/bm_otel_slo/) | Tool | Industrial Prometheus/OpenMetrics, W3C traceparent & SRE SLO burn-rate CLI |
| [`bm_webhook_cli`](tools/bm_webhook_cli/) | Tool | Industrial GitHub/Stripe/Slack webhook HMAC & JWT HS256/EdDSA verifier CLI |
| [`bm_proto_inspect`](tools/bm_proto_inspect/) | Tool | Industrial Protobuf v3 wire dissector & .proto schema validator CLI |
| [`bm_jq`](tools/bm_jq/) | Tool | Industrial JSON query, projection, table & CI assertion CLI over bm_json_query |
| [`bm_csv_audit`](tools/bm_csv_audit/) | Tool | Industrial CSV/TSV schema profiler, filter/group-by query & data-quality gate CLI |
| [`bm_doc_lint`](tools/bm_doc_lint/) | Tool | Industrial Markdown/GFM TOC generator, heading-anchor & relative-link auditor CLI |
| [`bm_template_cli`](tools/bm_template_cli/) | Tool | Industrial deterministic template renderer, syntax checker & codegen CLI over bm_template_ast |
| [`bm_openapi_cli`](tools/bm_openapi_cli/) | Tool | Industrial HTTP route-collision auditor, param matcher & OpenAPI 3.1 spec CLI |
| [`bm_petri_check`](tools/bm_petri_check/) | Tool | Industrial Petri-net deadlock, safety-invariant & reachability model-checker CLI |
| [`bm_sec_scan_cli`](tools/bm_sec_scan_cli/) | Tool | Industrial CWE static security scanner & OASIS SARIF 2.1.0 exporter CLI |
| [`bm_bin_cli`](tools/bm_bin_cli/) | Tool | Industrial binary forensics, magic sniffer, Shannon entropy & 80-col hexdump CLI |
| [`bm_x509_inspect`](tools/bm_x509_inspect/) | Tool | Industrial X.509 certificate chain, key-usage, SAN & TLS expiry auditor CLI |
