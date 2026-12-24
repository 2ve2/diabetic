{
  description = "DiabStep AI dev shell";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
      forAll = f: nixpkgs.lib.genAttrs systems (s: f nixpkgs.legacyPackages.${s});
    in {
      devShells = forAll (pkgs:
        let
          python = pkgs.python3.withPackages (ps: with ps; [
            fastapi
            uvicorn
            python-multipart
            onnxruntime
            pillow
            numpy
            # tests
            pytest
            httpx
            onnx
          ]);
          # CPU-only TensorFlow for smoke-testing the training notebook locally.
          # Real training runs on Kaggle or Colab GPUs.
          trainingPython = pkgs.python3.withPackages (ps: with ps; [
            tensorflow
            keras
            tf2onnx
            onnxruntime
            scikit-learn
            scipy
            pillow
            numpy
            kagglehub
            gdown
            nbformat
          ]);
        in {
          default = pkgs.mkShell {
            packages = [ python pkgs.bun pkgs.nodejs-slim ];
          };
          training = pkgs.mkShell {
            packages = [ trainingPython pkgs.git pkgs.unzip ];
          };
        });
    };
}
