"""Rebuild Lumé's local illumination model with Python 3.11, torch 2.8 and numpy.
Run from the repository root. No user photographs or network access required.
"""
from pathlib import Path
import math
import torch
from torch import nn

torch.manual_seed(29)
torch.set_num_threads(3)


def examples(n):
    def uniform(lo, hi):
        return torch.rand(n, 1, 1) * (hi - lo) + lo

    # Random area light reflected in a convex natural nail; the orientation prior
    # follows the finger but does not fix the lighting direction.
    a = uniform(-math.pi, math.pi)
    prior = -.36 * a.cos() - .23 * a.sin()
    x = (prior + uniform(-.44, .44)).clamp(-.72, .72)
    y = uniform(-.5, .38)
    spread = uniform(.08, .32)
    energy = uniform(.12, .65)
    slant = uniform(-.32, .32)
    t = torch.linspace(-1, 1, 12)
    v, u = torch.meshgrid(t, t, indexing='ij')
    u = u * .78 + uniform(-.06, .06)
    v = v * .73 + uniform(-.08, .08)
    nx = u * (1 + .2 * v.square()) + .04 * u**3
    ny = v * (.7 + .25 * u.square())
    nz = (1 - .54 * nx.square() - .38 * ny.square()).clamp(.05).sqrt()
    diffuse = .54 + .46 * (nz + nx * x + ny * y)
    specular = torch.exp(-((nx - x - slant * (ny - y)) / spread)**2
                         - ((ny - y) / .48)**4)
    patch = uniform(.25, .92) * diffuse + energy * specular
    patch += uniform(.003, .045) * torch.randn_like(patch)
    # Imperfect segmentation, uneven pigmentation and a partially visible free edge.
    patch += uniform(-.13, .14) * (v < uniform(-1, -.47))
    patch = patch.clamp(.01, 1)
    mean = patch.mean((1, 2), keepdim=True)
    inputs = torch.cat([((patch - mean) * 4).flatten(1), prior.flatten(1)], dim=1)
    targets = torch.cat([x, y, (spread - .2) * 3, (energy - .385) * 1.4, slant], dim=2).squeeze(1)
    return inputs, targets


model = nn.Sequential(nn.Linear(145, 64), nn.SiLU(), nn.Linear(64, 32),
                      nn.SiLU(), nn.Linear(32, 5))
optimizer = torch.optim.AdamW(model.parameters(), lr=.003)
test_x, test_y = examples(2048)
for step in range(2600):
    x, y = examples(128)
    loss = nn.functional.mse_loss(model(x), y)
    optimizer.zero_grad()
    loss.backward()
    optimizer.step()
    if step == 2000:
        optimizer.param_groups[0]['lr'] = .0006

with torch.no_grad():
    errors = (model.eval()(test_x) - test_y).abs().mean(dim=0)
    print("Held-out synthetic MAE:", errors.tolist())
    print("Fixed-direction baseline MAE:", (test_x[:, -1] - test_y[:, 0]).abs().mean().item())
    assert errors[0] < .11
    params = torch.cat([p.flatten() for p in model.parameters()])

# A conditional neural field extends the estimated light onto unseen gel.
# Learn shared diffuse, clear-coat and satin maps, never RGB artwork.
def field_examples(n):
    def rand():
        return torch.rand(n, 1) * 2 - 1
    x, y = rand() * .72, rand() * .5
    spread, energy, slant = rand() * .12 + .2, rand() * .265 + .385, rand() * .32
    u, v = rand(), rand()
    # Importance-sample near specular highlights.
    axis = x * (.88 - .36 * v.square()) + slant * (v-y) * .53
    u = torch.where(torch.rand_like(u) < .42, axis + rand() * .23, u).clamp(-1, 1)
    d = u - axis
    t = v - y * .93
    gloss = torch.exp(-((d / (.042 + .27*spread)) ** 4) - (t/.47)**6)
    window = torch.exp(-((d + .05)/.21)**2 - (t/.67)**4)
    point = torch.exp(-((d-.074)/.068)**2 - ((t+.36)/.095)**2)
    bounce = torch.exp(-((u+.58*x)/.48)**2 - ((v-.54)/.45)**2)
    rim = torch.exp(-((u.abs()-.86)/.085)**2 - (v/.75)**4)
    diffuse = 1.025 + .36*u*x + .17*v*y - .19*u.square() - .22*u**8 - .22*v**10
    satin = .085*window + .042*bounce
    reflection = (.34+energy)*(.52*gloss + .21*window + .39*point) + .059*bounce + .17*rim
    features = torch.cat([x,y,spread,energy,slant,u,v,d,t,u.abs(),d.abs(),t.abs()],dim=1)
    return features, torch.cat([diffuse,reflection,satin*6],dim=1)

field = nn.Sequential(nn.Linear(12, 24), nn.SiLU(), nn.Linear(24, 24), nn.SiLU(), nn.Linear(24,3))
opt = torch.optim.AdamW(field.parameters(), lr=.007)
holdout, reference = field_examples(4096)
for step in range(4300):
    inputs, target = field_examples(512)
    pred = field(inputs)
    loss = ((pred-target).square()*torch.tensor([1.,2.,.25])).mean()
    opt.zero_grad()
    loss.backward()
    opt.step()
    if step==3600:
        opt.param_groups[0]['lr']=.001
with torch.no_grad():
    mae = (field.eval()(holdout)-reference).abs().mean(dim=0)
    print("Neural field MAE:",mae.tolist())
    assert mae[1] < .045
    params = torch.cat([params]+[p.flatten() for p in field.parameters()])
    Path('static/photo/gel-light-v1.bin').write_bytes(params.numpy().astype('<f4').tobytes())
