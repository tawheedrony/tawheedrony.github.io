---
title: Exploring Representation Geometry of Looped Transformers
description: A layer-by-layer analysis of how repeated passes through a shared core change hidden representations across six looped language models and two non-looped controls.
image: /assets/img/blog/looped-geometry/rankme.png
math: true
numbered: true
code: https://github.com/tawheedrony/loop_hidden_geom
---

## Introduction

A *looped transformer* applies a block of its layers several times with the same weights. In a standard transformer, the number of parameters a model stores (its *size*) and the number of sequential computation steps each token undergoes (its *depth*) grow together. Looping separates the two: additional passes increase depth while leaving size unchanged ([Louapre, 2026](https://huggingface.co/spaces/dlouapre/looped-transformers)). The idea dates back at least to the Universal Transformer ([Dehghani et al., 2018](https://arxiv.org/abs/1807.03819)), and several recent open-weight language models have adopted it.

Recent work has examined what looping contributes to model behavior. In controlled experiments on small models, [Louapre (2026)](https://huggingface.co/spaces/dlouapre/looped-transformers) shows that additional passes extend multi-step reasoning but do not increase the number of facts a model can store. Less is known about the internal effect of a pass in released models. This post asks **how each additional pass changes the hidden representation**: whether successive passes refine a single solution, repeat the same computation, or perform distinct functions.

We track hidden states through six looped models and two non-looped controls. The analysis yields four findings:

1. **Looped models operate in distinct modes.** Huginn converges toward a fixed state, whereas Nanbeige, Inkling, and Dory behave more like a fixed sequence of stages. The connection between passes appears to shape this behavior more than the number of passes.
2. **Geometry and loss capture different aspects of a pass.** Nanbeige's second pass reduces the loss by approximately 5 nats, while Dory's three additional passes alter the representation at least as much yet together reduce it by only 0.07 nats.
3. **The connection filters the state between passes.** At the pass boundaries of Nanbeige and Dory, a single direction holds 40–76% of the variance and the effective rank collapses. The connection discards this direction, so the state entering the next pass remains well spread, and removing variation along that direction preserves the loss.
4. **Shared layers retain a recognizable role across passes.** The update a layer computes in one pass resembles its own update in the next, and this correspondence is clearer in updates than in states.

The code, the metrics behind every figure, and the plotting scripts are available on [GitHub](https://github.com/tawheedrony/loop_hidden_geom).

## Background and terminology

We follow the terminology of [Louapre (2026)](https://huggingface.co/spaces/dlouapre/looped-transformers), whose prelude/core/coda vocabulary originates with Huginn ([Geiping et al., 2025](https://arxiv.org/abs/2502.05171)).

Each token is represented by a vector, the *residual stream*. A layer reads this vector, computes an *update*, and adds it back to the stream. A looped transformer arranges its layers into three parts:

- the **prelude**, a group of layers that runs once and maps token embeddings to the internal representation;
- the **core**, the block of layers that is repeated;
- the **coda**, a group of layers that runs once and maps the internal representation to a next-token prediction.

One traversal of the core is a **pass**, and one execution of a layer is a **layer application**. A model with $$L_{\text{pre}}$$ prelude layers, $$L_{\text{core}}$$ core layers, and $$L_{\text{coda}}$$ coda layers that performs $$T$$ passes therefore stores $$L_{\text{pre}} + L_{\text{core}} + L_{\text{coda}}$$ layers but applies $$L_{\text{pre}} + T\,L_{\text{core}} + L_{\text{coda}}$$. We write $$h_{t,\ell}$$ for the state read by core layer $$\ell$$ in pass $$t$$. We call the last layer application of a pass a **pass boundary**, and the operation that carries the state from one pass to the next the **connection**.

## Models

| Model | Prelude / core / coda | Passes | Layers stored | Layers applied |
| ----- | --------------------- | ------ | ------------- | -------------- |
| [Muse Glimmer 1.5](https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B) (30B) | non-looped | – | 52 | 52 |
| [Qwen3.5 4B](https://huggingface.co/Qwen/Qwen3.5-4B) | non-looped | – | 32 | 32 |
| Nanbeige [4.2](https://huggingface.co/Nanbeige/Nanbeige4.2-3B) and [4.3](https://huggingface.co/Nanbeige/Nanbeige4.3-3B) (3B) | 0 / 22 / 0 | 2 | 22 | 44 |
| Inkling 2 [Mini](https://huggingface.co/thinkingmachines/Inkling-2-Mini) and [Mini Base](https://huggingface.co/thinkingmachines/Inkling-2-Mini-Base) | 6 / 12 / 6 | 3 | 24 | 48 |
| [Dory 2.0 4B](https://huggingface.co/nvidia/NVIDIA-Nemotron-Labs-Dory2.0-4B-BF16) | 14 / 24 / 14 | 4 | 52 | 124 |
| [Huginn 3.5B](https://huggingface.co/tomg-group-umd/huginn-0125) | 2 / 4 / 2 | 32 | 8 | 132 |

For Dory, each attention, recurrent, or MLP block is counted as a separate layer, so its depth is not directly comparable with that of the other models; because `transformers` does not include Dory 2.0, we run it through a custom PyTorch port.

The models also differ in the connection between passes, a distinction that proves important throughout the analysis:

- **Nanbeige** uses a normalized form of *plain repetition*. The output of pass 1 is normalized and becomes the input to pass 2.
- **Inkling** *restarts from the prelude output*. The first core layer reads the same input in every pass, and later passes additionally receive a gated message from the previous pass ([Louapre, 2026](https://huggingface.co/spaces/dlouapre/looped-transformers)).
- **Dory** uses a *gated update*. A learned gate blends the output of each pass into a running state, and the layers are conditioned on the current pass index.
- **Huginn** *re-reads the prelude output* at every pass while updating a state initialized with random noise.

## Methodology

### Data and representations

We sample 1,024 documents from FineWeb (the `sample-10BT` subset; [Penedo et al., 2024](https://arxiv.org/abs/2406.17557)) and 1,024 passages from WikiText ([Merity et al., 2016](https://arxiv.org/abs/1609.07843)). Each text contains at least 64 words and is truncated to 512 tokens. At every layer application, we record the hidden state of the last token, yielding a cloud of 1,024 points per dataset; Inkling's 24 stored layers thus produce 48 such clouds.

### Geometry of a single layer application

Three measures characterize each cloud:

- *RankMe* ([Garrido et al., 2022](https://arxiv.org/abs/2210.02885)) is an effective rank that estimates the number of directions over which the cloud is spread.
- *TwoNN* ([Facco et al., 2017](https://doi.org/10.1038/s41598-017-11873-y)) estimates intrinsic dimension—the number of dimensions the cloud occupies locally—from nearest-neighbor distances.
- *Logit-lens loss* ([nostalgebraist, 2020](https://www.lesswrong.com/posts/AcKRB8wDpdaN6v6ru/interpreting-gpt-the-logit-lens)) applies the model's output head to an intermediate state and measures the negative log-likelihood (NLL) of the next token.

### Similarity between layer applications

We compare pairs of clouds with linear CKA ([Kornblith et al., 2019](https://arxiv.org/abs/1905.00414)), SVCCA ([Raghu et al., 2017](https://arxiv.org/abs/1706.05806)), and both mean and projection-weighted CCA ([Morcos et al., 2018](https://arxiv.org/abs/1806.05759)) on the top 50 principal components. The overall design draws on two studies of layerwise geometry in language models ([Li et al., 2025](https://arxiv.org/abs/2509.23024); [Joshi et al., 2025](https://arxiv.org/abs/2511.20315)).

Unless stated otherwise, figures show one model per family, and captions link to versions covering all models. In the figures, "loop" denotes the core.

### Choice of measured state

Choosing which state to measure requires care. Inkling's raw layer outputs reset to zero every six layers, so measuring them produces a sawtooth pattern that reflects how the model organizes its residual stream rather than what it computes. For Inkling and Huginn, we therefore analyze the input each layer reads; for all other models, we use the standard residual stream.

![Mean norm and TwoNN dimension of Inkling's layer inputs and raw layer outputs. The raw outputs form a sawtooth that resets every six layers.](/assets/img/blog/looped-geometry/inkling_block_artifact.png)
*Inkling 2 Mini on WikiText. The norm of the raw output (green) resets every six layers, whereas the norm of the layer input (blue) remains smooth.*

## Geometry across layer applications

We first examine each layer application in isolation, asking whether the loop leaves a visible trace in the geometry.

### Effective rank follows the pass structure

![RankMe across layers for six models. Inkling rises and falls within each pass, and Nanbeige and Dory drop sharply at pass boundaries.](/assets/img/blog/looped-geometry/rankme.png)
*Effective rank after each layer application. [All models](/assets/img/blog/looped-geometry/full/geometry_profile.png).*

In the two non-looped models, effective rank varies comparatively smoothly with depth. In the looped models, it reflects the pass structure in a way that depends on the connection:

- In **Inkling**, effective rank expands and contracts once per pass.
- In **Nanbeige and Dory**, it collapses abruptly at pass boundaries and recovers one layer application later. On FineWeb, the effective rank of Nanbeige 4.2 falls from 483 to 15 and returns to more than 400.
- In **Huginn**, it settles into a small periodic cycle.

The abrupt collapse in Nanbeige and Dory is the most striking of these patterns. Before examining it directly, we ask whether the other two measures register it.

### Intrinsic dimension remains stable at pass boundaries

![TwoNN intrinsic dimension across layers for six models, on a log scale.](/assets/img/blog/looped-geometry/twonn.png)
*TwoNN intrinsic dimension. The high initial value for Huginn reflects its random initial state.*

TwoNN shows no corresponding drop at these boundaries. The two measures therefore disagree on the same states—a first indication that the collapse in effective rank should not be taken at face value.

Intrinsic dimension does tend to decrease late in the network, more strongly on WikiText than on FineWeb:

| Model | FineWeb, peak → final state | WikiText, peak → final state |
| ----- | --------------------------- | ---------------------------- |
| Muse Glimmer 1.5 | 44 → 35 | 34 → 13 |
| Qwen3.5 4B | 38 → 28 | 38 → 17 |
| Nanbeige 4.2 | 47 → 34 | 45 → 27 |
| Inkling 2 Mini | 48 → 31 | 40 → 13 |
| Dory 2.0 | 80 → 32 | 48 → 14 |

One candidate explanation is the identity of the last token, since approximately 93% of the WikiText passages end in a period. However, FineWeb documents ending in a period still reach a final dimension near 30 in Muse and Dory, so this factor cannot be the main cause. The difference between the datasets remains unexplained.

### Predictions become decodable late

![Logit-lens loss across layers for six models. Loss stays high for most of the network and drops near the end.](/assets/img/blog/looped-geometry/nll.png)
*Logit-lens loss at each layer application (256 texts per dataset).*

In every model, the logit-lens loss remains high through most of the network. Inkling moves toward a prediction at the end of each pass and then restarts. In Dory, approximately 90% of the improvement occurs in the coda, after the final pass.

A high logit-lens loss within the core does not imply that the core is inactive. It indicates only that the state is not yet in a form the output head can decode. Determining what the passes contribute requires comparing them with one another.

## Similarity between passes

### Correspondence between shared layers

![CKA between all pairs of layers for six models. Inkling and Dory show diagonal stripes between passes, and Huginn is one bright block.](/assets/img/blog/looped-geometry/cka.png)
*Linear CKA between every pair of layer applications on FineWeb. All models: [FineWeb](/assets/img/blog/looped-geometry/full/cka_fineweb.png), [WikiText](/assets/img/blog/looped-geometry/full/cka_wikitext.png).*

The faint diagonal stripes in Inkling and Dory indicate that a core layer in one pass most closely resembles the same layer in the next pass. Huginn instead forms a single block of high similarity because its later passes barely alter the state.

Tracking each core layer across consecutive passes gives a more detailed view:

![Similarity of the same layer in consecutive passes under three indices, with chance levels.](/assets/img/blog/looped-geometry/similarity.png)
*Similarity of the same core layer in consecutive passes on FineWeb. All models: [FineWeb](/assets/img/blog/looped-geometry/full/similarity_fineweb.png), [WikiText](/assets/img/blog/looped-geometry/full/similarity_wikitext.png).*

The three designs follow distinct trajectories:

- The two passes of **Nanbeige** begin nearly unrelated, become similar, and then diverge.
- The passes of **Inkling** begin identical by construction, separate after one layer, and gradually converge again.
- The passes of **Dory** are most similar early in the core and diverge with depth.

These comparisons are meaningful only relative to a chance level, which we estimate by shuffling the texts so that no correspondence remains. For the three models shown, SVCCA yields values near 0.9, suggesting strong agreement, yet still returns 0.87–0.89 after shuffling. With 1,024 texts and thousands of dimensions, SVCCA is therefore nearly uninformative in this setting. CKA and CCA on the top 50 components remain well above their respective chance levels, so we rely on those indices.

### Only Huginn converges

![Huginn's change per pass, gap between random starts, effect of numerical precision, and TwoNN under different starting states.](/assets/img/blog/looped-geometry/huginn_convergence.png)
*Huginn evaluated for up to 64 passes. Top: both datasets. Bottom left: 16-bit and 32-bit arithmetic. Bottom right: different initial states.*

Huginn is the only model that exhibits the iterative refinement the term "loop" might suggest. Its relative change per pass decreases from over 90% to under 2% by pass 32, and two different random initial states lead to nearly the same final state.

Two controls clarify these curves. First, the plateau is largely a rounding effect: in 32-bit arithmetic, the change per pass continues to fall well below the 16-bit floor, although we tested this on only eight texts per dataset. Second, the high intrinsic dimension of the early passes originates in the random initialization. It disappears when all texts share the same initial state, and all initializations agree after approximately six passes.

## Effect of the number of passes on the loss

The preceding sections describe how passes differ, but not whether those differences matter. We therefore vary the number of passes for each looped model and measure the final loss.

![Final loss against the number of passes for four models.](/assets/img/blog/looped-geometry/pass_sweep.png)
*Final loss by number of passes (256 texts per dataset). Vertical axes differ between panels. [All models](/assets/img/blog/looped-geometry/full/pass_sweep.png).*

| Model (released passes) | FineWeb loss, 1 pass → released number | Change with one further pass |
| ----------------------- | -------------------------------------- | ---------------------------- |
| Nanbeige 4.2 (2) | 9.08 → 3.61 | +5.64 |
| Nanbeige 4.3 (2) | 8.74 → 3.92 | +8.72 |
| Inkling 2 Mini (3) | 3.08 → 2.42 | +0.28 |
| Inkling 2 Mini Base (3) | 2.93 → 2.35 | +0.17 |
| Dory 2.0 (4) | 2.93 → 2.86 | +0.11 |
| Huginn (32) | 4.64 → 2.64 | none at 48 passes |

Aside from Huginn, every model reaches its lowest loss at exactly the released number of passes, and Nanbeige fails at any other. Inkling is a partial exception beyond its training budget: its loss worsens at four passes, then improves again and nearly returns to its three-pass level at six passes—a multiple of its three-pass cycle—in both the base and post-trained checkpoints. In Dory, most of the small improvement over one pass arrives in the second pass, with diminishing returns thereafter. Huginn's loss is nearly flat after approximately 16 passes, suggesting that about half of its passes could be omitted on this type of text. These results agree with [Louapre (2026)](https://huggingface.co/spaces/dlouapre/looped-transformers), who observes that returns from additional passes cease a few passes beyond the number used in training.

A comparison with the similarity analysis shows that geometric and functional change are largely decoupled. Consecutive passes of Dory differ at least as much as those of Nanbeige or Inkling, with a mean CKA of 0.72–0.76 compared with 0.81 and 0.77–0.79, respectively. Yet Dory's three additional passes together reduce the loss by only 0.07 nats, whereas Nanbeige's second pass reduces it by approximately 5 nats. **A large change in geometry is therefore not evidence of a large change in prediction.**

This conclusion concerns next-token loss on ordinary text, not the overall utility of a pass. Dory was trained to operate with one to four passes ([Ladhak et al., 2026](https://arxiv.org/abs/2610.12582)), so a strong single-pass prediction is expected. Its [model card](https://huggingface.co/nvidia/NVIDIA-Nemotron-Labs-Dory2.0-4B-BF16) reports that accuracy on AIME25 increases from 74.8 to 94.6 between one and four passes. Whatever these passes contribute to reasoning, the average next-token loss barely reflects it.

## The rank collapse at pass boundaries

The decoupling of geometry and function raises a question about the collapse observed earlier. At pass boundaries in Nanbeige and Dory, a single direction abruptly dominates the variance of the cloud.

![Share of variance held by the top principal component across layers. Nanbeige and Dory spike at pass boundaries.](/assets/img/blog/looped-geometry/top_direction.png)
*Share of variance held by the top principal component. [All models, with the high-norm control](/assets/img/blog/looped-geometry/full/boundary_direction_profile.png).*

A natural interpretation is that the model compresses its state into a bottleneck before the next pass. We test this interpretation by asking whether the direction is stable, whether it accounts for the collapse, and whether the model depends on it.

### Stability of the dominant direction

For each layer application $$i$$, we compute the top principal component $$v_1^{(i)}$$ and compare directions by the absolute value of their cosine similarity.

![Alignment of each layer's top direction with the one at the end of pass 1, for Nanbeige and Dory.](/assets/img/blog/looped-geometry/direction_alignment.png)
*Alignment of the top direction at each layer application with the top direction at the end of pass 1. All pairs of layer applications: [all models](/assets/img/blog/looped-geometry/full/boundary_direction_alignment.png).*

- **Recurrence.** Dory reuses the same direction at all four pass boundaries, with cosine similarities of 0.98–1.00; unlike Nanbeige, this direction is distributed across many coordinates rather than aligned with a single axis. Between boundaries, it is no longer the top component. Nanbeige shows a single spike at the end of pass 1, where the direction aligns almost exactly with one coordinate (index 2279) in both versions 4.2 and 4.3.
- **Dataset independence.** FineWeb and WikiText yield the same direction, with a cosine similarity of at least 0.99.
- **Robustness to outliers.** Excluding the 10% of texts with the largest norms leaves the direction unchanged but reduces its dominance. In Nanbeige 4.3 on FineWeb, its share of the variance drops from 76% to 45%.

Looping is not strictly necessary for this phenomenon: Qwen, a non-looped model, shows a weaker spike at layer 27, where the top component—mostly concentrated on a single coordinate—holds 14–25% of the variance.

### Contribution to the collapse

Next, we remove the top 1, 2, 5, or 10 principal components and recompute the effective rank.

![RankMe after removing the top 0, 1, 2, 5, or 10 principal components.](/assets/img/blog/looped-geometry/pc_removal.png)
*Effective rank on FineWeb after removing the top principal components. All models, with TwoNN and CKA: [FineWeb](/assets/img/blog/looped-geometry/full/pc_removal_fineweb.png), [WikiText](/assets/img/blog/looped-geometry/full/pc_removal_wikitext.png). Full CKA maps after PC removal: [FineWeb](/assets/img/blog/looped-geometry/full/pc_removal_cka_fineweb.png), [WikiText](/assets/img/blog/looped-geometry/full/pc_removal_cka_wikitext.png).*

| RankMe on FineWeb | One layer application before | At the pass boundary | Boundary, top component removed |
| ----------------- | ---------------------------- | -------------------- | ------------------------------- |
| Nanbeige 4.2 | 483 | 15 | 511 |
| Nanbeige 4.3 | 447 | 8 | 470 |
| Dory, end of pass 1 | 580 | 20 | 498 |
| Dory, end of pass 2 | 489 | 26 | 358 |
| Dory, end of pass 3 | 527 | 24 | 412 |
| Dory, end of pass 4 | 437 | 35 | 365 |

In Nanbeige and Dory, a single component accounts for most of the collapse—and for the sharp dark boundary bands in their CKA maps. Removing just the top principal component largely restores consecutive-layer CKA across pass boundaries, turning abrupt discontinuities back into smooth transitions. Inkling behaves differently: its contractions persist even after removing ten components, with the effective rank rising from approximately 130 to 360 while neighboring layer applications remain near 600. The compression in Inkling is therefore distributed over many directions.

### Functional role of the dominant direction

Whether the model depends on this direction can be determined only by intervention. During the forward pass, we modify the state of every token at a chosen layer application:

$$
h' = h - \alpha\,\big((h-\mu)^\top v_1\big)\,v_1
$$

Here, the mean $$\mu$$ and the direction $$v_1$$ are estimated on separate held-out documents, and $$\alpha$$ ranges from 0 (no change) to 1 (complete removal of the variation along $$v_1$$). We compare this intervention with three controls: removing a random direction, applying an edit of equal magnitude along a random direction, and running the same interventions mid-pass.

![Change in loss when the dominant direction is removed, against controls, at pass boundaries and mid-pass.](/assets/img/blog/looped-geometry/boundary_direction_ablation.png)
*Change in loss on FineWeb (96 documents; bands show 95% intervals). The curve for the dominant direction (red) coincides with the random-direction curve at zero. All sites: [FineWeb](/assets/img/blog/looped-geometry/full/boundary_direction_ablation.png), [WikiText](/assets/img/blog/looped-geometry/full/boundary_direction_ablation_wikitext.png).*

| Change in loss at $$\alpha = 1$$, FineWeb / WikiText | Dominant direction removed | Equal magnitude, random direction |
| ---------------------------------- | -------------------------- | --------------------------- |
| Nanbeige 4.2, end of pass 1 | +0.003 / +0.002 | +0.38 / +0.54 |
| Nanbeige 4.3, end of pass 1 | +0.001 / −0.009 | +0.33 / +0.60 |
| Dory, end of pass 1 | −0.003 / −0.005 | +1.67 / +1.63 |
| Dory, end of pass 2 | −0.001 / −0.001 | +0.05 / +0.04 |
| Dory, end of pass 3 | −0.001 / −0.001 | +0.07 / +0.06 |
| Dory, end of pass 4 | 0.000 / −0.001 | +2.53 / +3.24 |
| Dory, all four boundaries | −0.004 / −0.008 | +4.96 / +5.43 |
| Qwen, layer 27 (non-looped) | +0.063 / +0.038 | +0.06 / +0.08 |

At pass boundaries, variation along a direction holding 40–76% of the variance can be removed without measurable harm, whereas an edit of equal magnitude along a random direction increases the loss, in some cases severely. In Dory, that random-edit penalty is far larger at the first and fourth boundaries than at the second and third, suggesting that the model relies most heavily on the initial state write and the final handoff into the coda while the two intermediate boundaries have a much smaller effect on next-token prediction. Qwen provides an informative contrast: removing its dominant direction does increase the loss, by about as much as the random edit on FineWeb and roughly half as much on WikiText.

Removing a random direction also has no effect, but that control is weak because a random direction carries almost no variance; the equal-magnitude edit is the appropriate comparison.

Away from the pass boundaries, removing the top direction of a layer application costs less than 0.01 nats in Dory. Nanbeige 4.3 incurs large loss increases at some mid-pass layers—much larger than in version 4.2—but these stem from a few tokens with extreme activation values, a phenomenon known as *massive activations* ([Sun et al., 2024](https://arxiv.org/abs/2402.17762)). Those increases disappear when these tokens are excluded from the intervention.

### The connection discards the dominant direction

The connection between passes explains why this intervention has no effect. We measure the share of variance along the dominant direction immediately before and after the connection:

| Share of variance along the direction | At the pass boundary | In the state read by the next stage |
| ------------------------------------- | -------------------- | ----------------------------------- |
| Nanbeige 4.2 and 4.3 | 40–76% | about 0% |
| Dory | 43–62% | at most 0.2% |

In Nanbeige, the normalization between passes assigns coordinate 2279 the smallest weight of all 3,072 coordinates. In Dory, the direction lies almost entirely within coordinates that the gated update barely transmits. In both cases, the model writes a large-magnitude component that its own connection then discards.

One qualification applies. In Nanbeige, removing the *mean* along this direction in addition to the variation increases the loss by 0.5–1.2 nats. Holding the normalization denominator fixed at its unedited value cuts this penalty roughly in half, showing that the constant offset matters both because it sets the normalization scale and through its own contribution to the next pass. In Dory, by contrast, removing the mean along the boundary direction still has almost no effect on the loss.

The collapse is therefore not a bottleneck. **The state transmitted to the next pass never collapses**: its own top direction holds only 4–10% of the variance. Accordingly, studies of looped models should measure geometry after the connection rather than before it.

## Similarity of layer updates

The remaining question is whether a shared layer performs the same work in each pass, as the diagonal stripes in the CKA maps suggest. States are poorly suited to this question because the residual stream accumulates, making neighboring states similar regardless of what each layer computes. We therefore compare the updates themselves:

$$
U_{t,\ell} = h_{t,\ell+1} - h_{t,\ell}
$$

We compute CKA between the updates of passes $$t$$ and $$t+1$$, both for the same core layer and for different core layers. For the non-looped models, we compare the first half of the network with the second half.

![CKA between layer updates in consecutive passes for Qwen, Inkling, and Dory, with averages for same and different layers.](/assets/img/blog/looped-geometry/update_similarity.png)
*Top: similarity between the updates of passes 1 and 2 on FineWeb. Bottom: averages over all pairs of consecutive passes. [All models](/assets/img/blog/looped-geometry/full/update_similarity.png).*

| CKA on FineWeb | Updates, same layer | Updates, different layers | States, same layer | States, different layers |
| -------------- | ------------------- | ------------------------- | ------------------ | ------------------------ |
| Dory 2.0 | 0.50 | 0.21 | 0.67 | 0.54 |
| Inkling 2 Mini | 0.59 | 0.35 | 0.67 | 0.51 |
| Nanbeige 4.2 | 0.48 | 0.37 | 0.75 | 0.72 |
| Huginn | 0.98 | 0.75 | 0.99 | 0.96 |
| Qwen (non-looped) | 0.39 | 0.40 | 0.74 | 0.75 |
| Muse (non-looped) | 0.40 | 0.42 | 0.62 | 0.67 |

Across consecutive passes on FineWeb, a layer's update is most similar to its own update in the neighboring pass almost every time in Huginn, Dory, and Inkling (92–98%), and nearly half the time in Nanbeige, compared with at most 6% in the non-looped controls. In every looped model, the gap between same-layer and different-layer similarity is wider for updates than for states, and the non-looped models show no such gap. WikiText exhibits the same pattern to a lesser degree: in Nanbeige, layer-to-layer state correspondence on WikiText is no longer distinguishable from chance under a layer-permutation test, whereas update correspondence remains strongly significant.

Shared weights make this result plausible but do not guarantee it. The input to each layer changes from pass to pass, and in Dory the layers are also conditioned on the pass index. Even so, shared layers retain a recognizable role across passes.

Comparing matched pairs within a family also confirms that these geometric signatures remain largely stable across training stages. Inkling 2 Mini and its base checkpoint share nearly identical rank, dimension, and cross-pass similarity profiles, differing mainly in stronger WikiText update self-matching in the base model and slightly sharper degradation beyond three passes after post-training. Nanbeige 4.2 and 4.3 likewise share the same pass behavior and even the same dominant boundary coordinate, differing chiefly in stronger mid-pass massive activations in version 4.3.

## Discussion

Taken together, the results support three conclusions.

**Looped transformers operate in distinct modes.** Huginn converges toward a fixed state. Inkling restarts each pass from the prelude output. Dory applies similar updates to a changing state. Nanbeige functions only as a two-stage network. Across these models, the connection between passes appears to matter more than the number of passes. Small-model experiments by [Louapre (2026)](https://huggingface.co/spaces/dlouapre/looped-transformers) likewise find that the connection shapes behavior: without a gate, the state norm grows with every pass, whereas a gated update keeps it stable.

**Similarity and functional importance are complementary measurements.** Two passes may differ substantially while having little effect on the loss, or resemble each other while having a large one.

**Interventions reveal which directions matter.** The largest direction in a state may be one the model is about to discard. Rank and similarity measurements therefore need interventional support before they can sustain claims about function.

## Limitations

- **Last-token representations.** The geometry describes how texts are arranged relative to one another, not how tokens are arranged within a text. Our estimates are based on 1,024 texts and reported without error bars, so trends are more reliable than exact values.
- **Next-token loss.** We do not evaluate how individual passes affect reasoning.

A direct extension would be to omit or swap individual passes while keeping the released number of passes as the baseline. If Dory's intermediate passes repeat similar computations, omitting one should have little effect; if Inkling's passes constitute distinct stages, swapping two of them should increase the loss.

## References
{: .unnumbered}

- Dehghani et al. (2018). [Universal Transformers](https://arxiv.org/abs/1807.03819).
- Facco et al. (2017). [Estimating the intrinsic dimension of datasets by a minimal neighborhood information](https://doi.org/10.1038/s41598-017-11873-y).
- Garrido et al. (2022). [RankMe: Assessing the downstream performance of pretrained self-supervised representations by their rank](https://arxiv.org/abs/2210.02885).
- Geiping et al. (2025). [Scaling up Test-Time Compute with Latent Reasoning: A Recurrent Depth Approach](https://arxiv.org/abs/2502.05171).
- Joshi et al. (2025). [Geometry of Decision Making in Language Models](https://arxiv.org/abs/2511.20315).
- Kornblith et al. (2019). [Similarity of Neural Network Representations Revisited](https://arxiv.org/abs/1905.00414).
- Ladhak et al. (2026). [One Model to Loop Them All: Elastic Latent Recurrence for Language Models](https://arxiv.org/abs/2610.12582).
- Li et al. (2025). [Tracing the Representation Geometry of Language Models from Pretraining to Post-training](https://arxiv.org/abs/2509.23024).
- Louapre (2026). [Looped Transformers: Thinking twice with the same weights](https://huggingface.co/spaces/dlouapre/looped-transformers).
- Merity et al. (2016). [Pointer Sentinel Mixture Models](https://arxiv.org/abs/1609.07843).
- Morcos et al. (2018). [Insights on representational similarity in neural networks with canonical correlation](https://arxiv.org/abs/1806.05759).
- nostalgebraist (2020). [Interpreting GPT: the logit lens](https://www.lesswrong.com/posts/AcKRB8wDpdaN6v6ru/interpreting-gpt-the-logit-lens).
- Penedo et al. (2024). [The FineWeb Datasets: Decanting the Web for the Finest Text Data at Scale](https://arxiv.org/abs/2406.17557).
- Raghu et al. (2017). [SVCCA: Singular Vector Canonical Correlation Analysis for Deep Learning Dynamics and Interpretability](https://arxiv.org/abs/1706.05806).
- Sun et al. (2024). [Massive Activations in Large Language Models](https://arxiv.org/abs/2402.17762).
