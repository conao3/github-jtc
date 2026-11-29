{
  description = "JTC-flavored GitHub frontend workspace";

  inputs = {
    flake-parts.url = "github:hercules-ci/flake-parts";
    nixpkgs.url = "github:NixOS/nixpkgs/nixpkgs-unstable";
    treefmt-nix.url = "github:numtide/treefmt-nix";
  };

  outputs =
    inputs@{ flake-parts, treefmt-nix, ... }:
    flake-parts.lib.mkFlake { inherit inputs; } {
      imports = [ treefmt-nix.flakeModule ];
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "aarch64-darwin"
      ];

      perSystem =
        {
          config,
          pkgs,
          ...
        }:
        let
          linuxDesktopPackages = with pkgs; [
            gtk3
            webkitgtk_4_1
            libsoup_3
            glib
            glib-networking
            gdk-pixbuf
            pango
            cairo
            atk
            at-spi2-atk
            at-spi2-core
            librsvg
            libayatana-appindicator
            zlib
            stdenv.cc.cc.lib
          ];

          tsrsPackage = "linux-${if pkgs.stdenv.hostPlatform.isAarch64 then "arm64" else "x64"}-musl";
          tsrsLockEntry =
            pkgs.lib.findFirst (pkgs.lib.hasPrefix "    \"@tsrs/${tsrsPackage}\":")
              (throw "bun.lock has no entry for @tsrs/${tsrsPackage}")
              (pkgs.lib.splitString "\n" (builtins.readFile ./bun.lock));
          tsrsLocked = builtins.match ".*\\[\"@tsrs/${tsrsPackage}@([^\"]+)\".*\"(sha512-[^\"]+)\".*" tsrsLockEntry;
          tsrsStatic = pkgs.runCommand "tsrs-${tsrsPackage}" { } ''
            mkdir $out
            tar -xzf ${
              pkgs.fetchurl {
                url = "https://registry.npmjs.org/@tsrs/${tsrsPackage}/-/${tsrsPackage}-${builtins.elemAt tsrsLocked 0}.tgz";
                hash = builtins.elemAt tsrsLocked 1;
              }
            } -C $out --strip-components=1
          '';
        in
        {
          devShells.default = pkgs.mkShell {
            inputsFrom = [ config.treefmt.build.devShell ];

            packages = [
              pkgs.bun
              pkgs.nodejs_latest
              pkgs.pkg-config
            ]
            ++ pkgs.lib.optionals pkgs.stdenv.hostPlatform.isLinux linuxDesktopPackages;

            LD_LIBRARY_PATH = pkgs.lib.optionalString pkgs.stdenv.hostPlatform.isLinux (
              pkgs.lib.makeLibraryPath [
                pkgs.webkitgtk_4_1
                pkgs.libsoup_3
                pkgs.glib-networking
                pkgs.stdenv.cc.cc.lib
              ]
            );

            shellHook = ''
              export PATH="$PWD/node_modules/.bin:$PATH"
            ''
            + pkgs.lib.optionalString pkgs.stdenv.hostPlatform.isLinux ''
              export GIO_EXTRA_MODULES="${pkgs.glib-networking}/lib/gio/modules''${GIO_EXTRA_MODULES:+:$GIO_EXTRA_MODULES}"
              export TSRS_BINARY="${tsrsStatic}/tsrs"
            '';
          };

          treefmt = {
            projectRootFile = "flake.nix";

            programs.nixfmt.enable = true;
          };
        };
    };
}
