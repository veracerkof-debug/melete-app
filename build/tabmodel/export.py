# Граф модели «звук → струна и лад» для приложения (запускается вручную, один раз; результат лежит рядом: graph.onnx и
# weights.json). Веса в репозиторий не кладутся: сборка берёт model_best.pt у автора (build/models.json) и перекладывает
# тензоры в tab.bin половинной точности (build/fetch-models.mjs, convert: "pt16"). Граф хранит только ссылки на tab.bin.
# python export.py <папка Guitar-Transcription> <папка cnn_mtl_…> <номер fold>; нужны torch, onnx, onnxruntime, pyyaml.
# Авторский пакет src при импорте тянет обучение (mlflow, torchaudio) — подключается только src.models.
import sys, types, json, zipfile, hashlib, os
import numpy as np, torch, yaml, onnx
from onnx import TensorProto, helper

code, weights, fold = sys.argv[1], sys.argv[2], sys.argv[3]
here = os.path.dirname(os.path.abspath(__file__))
for n in ('src', 'src.models'):
    m = types.ModuleType(n); m.__path__ = [os.path.join(code, *n.split('.'))]; sys.modules[n] = m
from src.models.cnn_mtl import cnn_mtl
pt = f'{weights}/fold_{fold}/model_best.pt'
sd = torch.load(pt, map_location='cpu', weights_only=True)
net = cnn_mtl(yaml.safe_load(open(weights + '/config.yaml'))).eval()
with torch.no_grad(): net({'hcqt': torch.zeros(1, 6, 144, 19), 'mel': torch.zeros(1, 1, 256, 19)})
net.load_state_dict(sd); net.eval()

class Wrap(torch.nn.Module):
    def __init__(self, m): super().__init__(); self.m = m
    def forward(self, hcqt, mel): return torch.softmax(self.m({'hcqt': hcqt, 'mel': mel})['tab_logits'].view(-1, 6, 21), -1)

w, x = Wrap(net).eval(), (torch.rand(2, 6, 144, 19), torch.rand(2, 1, 256, 19))
full = '/tmp/tab-full.onnx'
torch.onnx.export(w, x, full, input_names=['hcqt', 'mel'], output_names=['prob'], dynamic_axes={k: {0: 'n'} for k in ('hcqt', 'mel', 'prob')},
                  opset_version=17, dynamo=False, do_constant_folding=False, training=torch.onnx.TrainingMode.PRESERVE)
# какой записи архива .pt отвечает тензор (записи не сжаты, тензоры лежат подряд целиком)
z = zipfile.ZipFile(pt); raw = {hashlib.sha256(z.read(n)).hexdigest(): n for n in z.namelist() if '/data/' in n}
g = onnx.load(full); parts, off, casts = [], 0, []
for t in g.graph.initializer:
    a = onnx.numpy_helper.to_array(t)
    if a.dtype != np.float32 or a.size < 8: continue
    entry = raw[hashlib.sha256(a.tobytes()).hexdigest()]
    parts.append([entry.split('/', 1)[1], a.size])
    name = t.name; t.ClearField('raw_data'); t.ClearField('float_data')
    t.name = name + '.h'; t.data_type = TensorProto.FLOAT16; t.data_location = TensorProto.EXTERNAL
    for k, v in (('location', 'tab.bin'), ('offset', str(off)), ('length', str(a.size * 2))): e = t.external_data.add(); e.key = k; e.value = v
    off += a.size * 2
    casts.append(helper.make_node('Cast', [name + '.h'], [name], to=TensorProto.FLOAT))
nodes = list(g.graph.node); del g.graph.node[:]; g.graph.node.extend(casts + nodes)
open(here + '/graph.onnx', 'wb').write(g.SerializeToString())
json.dump(parts, open(here + '/weights.json', 'w'), separators=(',', ':'))
print('тензоров', len(parts), 'tab.bin', off, 'граф', os.path.getsize(here + '/graph.onnx'))
