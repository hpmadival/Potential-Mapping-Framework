# The five methods, explained simply

All five methods do the same job: take several layers and produce a map from low to high potential. They differ in **how they decide how much each layer matters**.

Every layer is first put on a common scale (see below), so a slope in degrees and a rainfall in millimetres can be combined.

## Putting layers on a common scale

- **Rating (1 to 5):** the cells of a layer are sorted into five equal-sized groups. The group that helps potential most gets 5. For a layer made of classes, like land cover, each class gets a rating from the theme recipe.
- **Membership (0 to 1):** a smooth version of the same idea.
- **Class:** the five equal-sized groups, without any direction. The data-driven methods use these.

## 1. AHP (Analytic Hierarchy Process)

**Idea:** compare layers two at a time ("is slope more important than rainfall, and by how much?"). The maths turns all the comparisons into one weight per layer.

**Result:** the weighted sum of the layer ratings.

**Check:** the *consistency ratio*. If your comparisons contradict each other, it rises. Below 0.1 is acceptable. In this framework the comparisons come from the importance scores (1 to 9) in each theme recipe.

**Strength:** needs no known points. **Weakness:** the answer depends on your judgement.

## 2. Fuzzy overlay

**Idea:** each layer gives a score from 0 (bad) to 1 (good). The scores are blended with the *gamma operator*.

- Gamma near 0: all layers must be good (like multiplying).
- Gamma near 1: any good layer is enough (like adding).
- Gamma 0.9 (the default) keeps a balance.

**Strength:** needs no points and avoids hard class edges. **Weakness:** the layers all count equally.

## 3. Frequency Ratio

**Idea:** for each class of each layer, compare *how much of the known points* fall in it with *how much of the area* it covers.

Frequency Ratio = (share of points in the class) divided by (share of area in the class)

- Above 1: the class holds more points than its size suggests, so it favours potential.
- Below 1: the class holds fewer.

**Result:** the sum of the ratios of every layer.

## 4. Shannon Entropy

**Idea:** start with the Frequency Ratios. A layer whose ratios are all similar tells us little about where points are. A layer whose ratios differ a lot tells us a lot.

The *information coefficient* measures this, from 0 (nothing) to 1 (a lot). Each layer's Frequency Ratio is multiplied by it.

**Result:** the sum over layers of (information coefficient times Frequency Ratio).

## 5. Random Forest

**Idea:** build many decision trees. Each tree learns simple rules such as "if slope is gentle and rainfall is high, points are likely". The trees vote, and the average vote is the map.

Known points are labelled 1. Random points in the study area are labelled 0. These are called *pseudo-absences*, because we cannot be sure nothing is there.

**Strength:** can learn complicated patterns. **Weakness:** needs enough points, and is harder to explain.

## Checking accuracy

Some points are held back and never used to fit the methods. For each map, the framework asks: if I pick one test point and one random place, how often does the map score the test point higher? That share is the **AUC**.

| AUC | Meaning |
|---|---|
| 0.5 | No better than a coin toss |
| 0.7 to 0.8 | Acceptable |
| 0.8 to 0.9 | Good |
| Above 0.9 | Excellent (check for mistakes if it is very high) |

AUC is only available when you give known points.

## The agreement map

For each method, the top 20 percent of cells count as "high potential". The agreement map counts how many methods agree on each cell. A cell where all methods agree is the most trustworthy. Cells where they disagree deserve a closer look.

## Which method when?

| Situation | Use |
|---|---|
| No field data at all | AHP and fuzzy overlay |
| A few dozen points | Add Frequency Ratio and Shannon Entropy |
| Many points | Add Random Forest |
