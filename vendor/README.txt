Paged.js v0.4.3 (MIT, https://pagedjs.org) prints the handbook in its PDF format.
EB Garamond and Lustria (SIL Open Font License 1.1, from Fontsource) are the fonts the handbook PDF uses.
pdf-lib v1.17.1 (MIT, https://pdf-lib.js.org) builds the signed PDFs for Sign.
MediaPipe Pose 0.5.1675469404 (Apache-2.0, Google, npm @mediapipe/pose) runs the pose model for Shot form (courtvision.html) on the device. The heavy model is left out.
all-MiniLM-L6-v2 int8 ONNX + vocab (Apache-2.0, sentence-transformers / Microsoft MiniLM) is the assistant's on-device search model (vendor/minilm). The file is byte-identical to Xenova/all-MiniLM-L6-v2 onnx/model_quantized.onnx on Hugging Face: sha256 afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1 (checked Dec 31, 2026). vocab.txt is the standard bert-base-uncased vocabulary, sha256 07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3.
onnxruntime-web 1.31.1 (MIT, Microsoft, npm onnxruntime-web) runs that model in the browser (vendor/onnxruntime-web: the wasm-only build).
