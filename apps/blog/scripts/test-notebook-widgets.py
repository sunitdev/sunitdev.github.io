"""Exercise the browser bridge with real ipywidgets and notebook-defined callbacks."""

import json
import sys
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
outputs = []
bridge = types.ModuleType("notebook_bridge")
bridge.emit = lambda value: outputs.append(json.loads(value))
sys.modules["notebook_bridge"] = bridge
worker = (ROOT / "apps/blog/public/notebook-worker.mjs").read_text()
bootstrap = worker.split("const bootstrap = String.raw`", 1)[1].split("`;", 1)[0]
namespace = {}
exec(bootstrap, namespace)


def message(widget, data):
    return namespace["_widget_message"](
        json.dumps({"modelId": widget.model_id, "data": data, "buffers": []})
    )


notebook = json.loads((ROOT / "notebooks/estimating-pi.ipynb").read_text())
for cell in notebook["cells"]:
    if cell["cell_type"] == "code":
        assert namespace["_execute"]("".join(cell["source"]))
state = namespace["_shell"].user_ns
assert state["simulate_pi"](10_000, 42)[1] == 3.126
assert state["simulate_pi"](100, 7) == state["simulate_pi"](100, 7)
for count, seed in [(100, 0), (100_000, 2_147_483_647)]:
    points, estimate = state["simulate_pi"](count, seed)
    assert len(points) == count and 0 <= estimate <= 4
    assert state["plot_points"](points).data.count("<circle ") == min(800, count)
# Same seed, different sample counts: the plot must change, not repeat the first points.
plots = [state["plot_points"](state["simulate_pi"](n, 42)[0]).data for n in (10_000, 12_500)]
assert plots[0] != plots[1]
assert "n = 12,500 · π ≈" in plots[1]
assert message(state["sample_slider"], {"method": "update", "state": {"value": 100}})
assert message(state["seed_input"], {"method": "update", "state": {"value": "7"}})
assert message(state["run_button"], {"method": "custom", "content": {"event": "click"}})
rendered = state["simulation_output"].outputs
assert "Points: 100\nSeed: 7\n" in rendered[0]["text"]
assert rendered[1]["data"]["image/svg+xml"].count("<circle ") == 100
assert message(state["seed_input"], {"method": "update", "state": {"value": "42"}})
assert message(state["run_button"], {"method": "custom", "content": {"event": "click"}})
assert "Seed: 42" in state["simulation_output"].outputs[0]["text"]
assert "Seed: 7" not in state["simulation_output"].outputs[0]["text"]
assert len(state["simulation_output"].outputs) == len(rendered)
for seed in ["", "1.5", "-1", "2147483648"]:
    assert message(state["seed_input"], {"method": "update", "state": {"value": seed}})
    assert state["run_button"].disabled
namespace["_reset"]()

# A different simulation and different controls require no renderer changes.
assert namespace["_execute"]("""
import ipywidgets as widgets
from IPython.display import display
rate = widgets.FloatSlider(value=2.5, min=0.5, max=5.0, step=0.5, description="Rate")
count = widgets.IntText(value=4, description="Count")
mode = widgets.Dropdown(options=["add", "multiply"], value="multiply", description="Mode")
label = widgets.Text(value="Result", description="Label")
enabled = widgets.Checkbox(value=True, description="Enabled")
button = widgets.Button(description="Calculate")
result = widgets.Output()
def calculate(_):
    with result:
        result.clear_output(wait=True)
        value = rate.value * count.value if mode.value == "multiply" else rate.value + count.value
        print(f"{label.value}: {value if enabled.value else 0}")
button.on_click(calculate)
display(widgets.VBox([rate, count, mode, label, enabled, button, result]))
""")
state = namespace["_shell"].user_ns
assert message(state["rate"], {"method": "update", "state": {"value": 3.5}})
assert message(state["count"], {"method": "update", "state": {"value": 6}})
assert message(state["button"], {"method": "custom", "content": {"event": "click"}})
assert state["result"].outputs[0]["text"] == "Result: 21.0\n"
assert message(state["mode"], {"method": "update", "state": {"index": 0}})
assert message(state["enabled"], {"method": "update", "state": {"value": False}})
assert message(state["button"], {"method": "custom", "content": {"event": "click"}})
assert state["result"].outputs[0]["text"] == "Result: 0\n"
assert json.loads(namespace["_widget_state"]())["state"]
namespace["_reset"]()


def run_notebook(name):
    namespace["_reset"]()
    document = json.loads((ROOT / f"notebooks/{name}.ipynb").read_text())
    for cell in document["cells"]:
        if cell["cell_type"] == "code":
            assert namespace["_execute"]("".join(cell["source"])), name
    return namespace["_shell"].user_ns


def svg(output):
    return output["data"]["image/svg+xml"]


# Bayes' rule: the numbers the essay quotes, validation, and live slider updates.
state = run_notebook("bayes-rule")
assert round(state["bayes"](0.01, 0.99, 0.95), 3) == 0.167
assert round(state["bayes"](0.2, 0.99, 0.95), 3) == 0.832
assert state["population_counts"](0.01, 0.99, 0.95) == {
    "sick_positive": 10,
    "healthy_positive": 50,
    "sick_negative": 0,
    "healthy_negative": 940,
}
try:
    state["bayes"](1.5, 0.99, 0.95)
    raise AssertionError("an out-of-range prevalence must be rejected")
except ValueError:
    pass
assert message(state["prevalence_slider"], {"method": "update", "state": {"value": 20.0}})
rendered = state["bayes_output"].outputs
assert "83.2%" in rendered[0]["text"] and "198 of them sick" in svg(rendered[1])
assert len(state["bayes_output"].outputs) == 2

# Gradient descent: stability limit, momentum, and the live path.
state = run_notebook("gradient-descent")
final_loss = lambda rate: state["loss"](*state["descend"](learning_rate=rate)[-1])  # noqa: E731
assert final_loss(0.08) < 1e-3 and final_loss(0.105) > 1e3
assert state["steps_to_reach"](1e-4, learning_rate=0.01, momentum=0.9) == 105
assert state["steps_to_reach"](1e-4, learning_rate=0.01) == 297
try:
    state["descend"](learning_rate=0)
    raise AssertionError("a zero learning rate must be rejected")
except ValueError:
    pass
assert message(state["rate_slider"], {"method": "update", "state": {"value": 0.105}})
assert "η = 0.105" in svg(state["descent_output"].outputs[0])
assert message(state["momentum_slider"], {"method": "update", "state": {"value": 0.5}})
assert "momentum 0.5" in svg(state["descent_output"].outputs[0])
assert len(state["descent_output"].outputs) == 1

# Neural network: training reaches the quoted accuracy; the panel trains on demand.
state = run_notebook("tiny-neural-network")
assert state["accuracy"](state["network"], state["points"]) == 1.0
assert message(state["hidden_slider"], {"method": "update", "state": {"value": 2}})
assert message(state["epochs_slider"], {"method": "update", "state": {"value": 200}})
assert message(state["train_button"], {"method": "custom", "content": {"event": "click"}})
rendered = state["network_output"].outputs
assert rendered[0]["text"].startswith("Final loss") and "2 hidden neurons" in svg(rendered[1])
assert state["network_note"].value == "Live results: 2 hidden neurons, seed 1."
assert message(state["seed_input"], {"method": "update", "state": {"value": "x"}})
assert state["train_button"].disabled
namespace["_reset"]()
print(
    "Notebook widget checks passed: Python values, callbacks, validation, plots, "
    "output replacement, a second simulation, and the Bayes, gradient descent, and "
    "neural network notebooks."
)
