"""Prépare le modèle visuel compact à partir de squeezenet1.1-7.onnx du ONNX Model Zoo."""
import argparse
import base64
import hashlib
import json
import os
import tempfile
from pathlib import Path

import onnx
from onnx import TensorProto, helper

DEST = Path(__file__).resolve().parents[1] / "interface/vision/squeezenet.js"
SHA_SOURCE = "1eeff551a67ae8d565ca33b572fc4b66e3ef357b0eb2863bb9ff47a918cc4088"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    source = parser.parse_args().source.read_bytes()
    if hashlib.sha256(source).hexdigest() != SHA_SOURCE:
        parser.error("Le fichier attendu est squeezenet1.1-7.onnx du ONNX Model Zoo.")
    original = onnx.load_model_from_string(source)
    couches = []
    for couche in original.graph.node:
        couches.append(couche)
        if "squeezenet0_concat7" in couche.output:
            break
    couches.append(helper.make_node("GlobalAveragePool", ["squeezenet0_concat7"], ["features"], name="pool_features"))
    utilises = {nom for couche in couches for nom in couche.input}
    poids = [p for p in original.graph.initializer if p.name in utilises]
    entree = helper.make_tensor_value_info("data", TensorProto.FLOAT, [1,3,160,160])
    sortie = helper.make_tensor_value_info("features", TensorProto.FLOAT, [1,512,1,1])
    graphe = helper.make_graph(couches, "squeezenet_features", [entree], [sortie], initializer=poids)
    modele = helper.make_model(graphe, ir_version=4, opset_imports=[helper.make_opsetid("", 7)])
    onnx.checker.check_model(modele)
    code = "window.MODELE_VISUEL=" + json.dumps(base64.b64encode(modele.SerializeToString()).decode("ascii")) + ";\n"
    with tempfile.NamedTemporaryFile("w", dir=DEST.parent, delete=False) as fichier:
        fichier.write(code)
    os.replace(fichier.name, DEST)
    print("Modèle prêt dans interface/vision/squeezenet.js")


if __name__ == "__main__":
    main()
