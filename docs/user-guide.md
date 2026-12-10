# User guide

This guide is for researchers using Helix Reborn to build and evaluate machine learning models on their own tabular
data. It describes what you can do in the app, in plain language, with no code required. If you're developing or
deploying Helix itself, see [architecture.md](architecture.md) and [deployment.md](deployment.md) instead.

- [Signing in](#signing-in)
- [Experiments](#experiments)
- [Uploading data](#uploading-data)
- [Exploring your data (EDA)](#exploring-your-data-eda)
- [Building a pipeline](#building-a-pipeline)
- [Running a pipeline and reading results](#running-a-pipeline-and-reading-results)
- [Evaluation](#evaluation)
- [Predicting on new data](#predicting-on-new-data)
- [Downloading files and using the model elsewhere](#downloading-files-and-using-the-model-elsewhere)
- [Limits](#limits)

## Signing in

Helix is invite-only: there's no sign-up page. An administrator invites you by email, and you'll receive a message
with a link to verify your address and set a password. Once that's done, sign in at the app's URL with your email and
password.

If you need access and haven't been invited, ask an administrator at your organisation to invite you from the Users
page.

## Experiments

An **experiment** is where everything about one modelling task lives: its dataset, the pipelines you've built, the
models you've trained (runs), their evaluations, and any predictions you've made. Most researchers create one
experiment per dataset or per research question.

From the Experiments page, click "New experiment" and give it a name and, optionally, a description. This takes you
straight to the experiment's Data tab so you can upload a dataset. An experiment's Overview tab is a dashboard: it
shows the dataset, your pipelines, your runs (with the best one highlighted), your most recent evaluations and your
most recent plots, plus a "Download everything" link that packages every file the experiment owns into a zip.

You can rename or add a description to an experiment at any time, and delete it when you're done — deleting an
experiment removes every pipeline, run, evaluation, prediction and stored file that belongs to it, so there's no way
to recover it afterwards.

## Uploading data

Each experiment holds exactly one dataset. Go to its Data tab and upload a CSV file. The rules:

- **CSV only**, comma-separated, UTF-8 text.
- **A header row** naming every column; each name must be unique and non-empty.
- **Numeric features only** (see [Limits](#limits) below) — text columns can still be used as the target for
  classification, or kept around as an ID column, but they can't be used as a feature a model trains on.
- **At least one data row**, and at most **50 MB**.

Once uploaded, Helix reads every column's type (numeric or text) and how many values are missing, and shows you a
summary. You can't upload a second dataset over the first — if you need to change the data, delete the experiment and
start a new one, or create a new experiment for the new data.

## Exploring your data (EDA)

The EDA ("exploratory data analysis") tab helps you understand your dataset before you build a pipeline. It gives
you a summary table and lets you generate plots:

- **Summary table**: for every column, whether it's numeric or text, how many values are missing, how many unique
  values there are, and for numeric columns the mean, standard deviation, minimum, median and maximum.
- **Normality tests**: runs a statistical test (Shapiro-Wilk and Kolmogorov-Smirnov) on every numeric column and
  tells you whether each one looks normally distributed. This matters because some models and some preprocessing
  choices assume roughly normal data; skewed columns are often good candidates for scaling or transformation.
- **Target distribution**: a histogram of one column (typically the column you intend to predict), so you can see
  its shape and spot class imbalance (for classification) or skew (for regression).
- **Correlation heatmap**: shows how strongly pairs of numeric columns move together. Highly correlated features
  often carry redundant information — useful to know before adding a correlation-threshold step to your pipeline.
- **Pairplot**: a grid of scatter plots between several numeric columns at once, so you can spot relationships and
  clusters that a single correlation number would hide.
- **PCA** and **t-SNE**: two different ways of compressing many numeric columns down to two dimensions you can plot,
  so you can look for structure (clusters, outliers, separability between classes) in high-dimensional data.

Every plot you generate is saved and appears in the Plots gallery below, and in the experiment's Files tab, so you
can come back to them later or download them.

## Building a pipeline

A **pipeline** describes, step by step, how to turn your raw columns into a trained model. You build one in the
Pipelines tab, without writing any code — every option in the editor comes from Helix's own catalog of supported
steps, so anything you can select is guaranteed to work.

A pipeline has:

1. **Problem type**: *classification* (predicting a category, e.g. "pass" or "fail") or *regression* (predicting a
   number, e.g. a concentration or a strength).
2. **Target column**: the column you want to predict. For regression it must be numeric.
3. **Feature columns**: the numeric columns the model is allowed to learn from. All numeric columns are selected by
   default; untick any you don't want used. Text columns can't be used as features (see [Limits](#limits)).
4. **ID column** (optional): a column — often a sample name or code — that's kept alongside the result when you
   later predict on new data, but never used as a feature.
5. **Preprocessing and feature-selection steps**, in the order they'll run. Typical examples: filling in missing
   values, scaling columns to comparable ranges, or dropping columns that are redundant or barely vary. Each step
   has its own settings, shown with their allowed ranges.
6. **Model**: the single algorithm that gets fitted, for example logistic regression, a random forest, XGBoost, an
   SVM, k-nearest neighbours, a neural network (MLP), or (for regression) linear/ridge/lasso/elastic-net regression.
   Each model has its own tunable settings.
7. **Train/test split**: what fraction of your data is held back to measure the model's performance, and a random
   seed so the split is reproducible. You can also turn on **cross-validation**, which repeatedly re-splits the
   training portion to get a more reliable estimate of performance — useful when your dataset is small and a single
   split might be lucky or unlucky.
8. **Hyperparameter search** (optional): instead of picking one set of model settings yourself, let Helix try many
   combinations and keep the best one, judged by cross-validation. Use *grid search* to try every combination of a
   small set of choices, or *random search* to sample a fixed number of combinations from a wider range — the better
   choice when there are many settings or wide ranges to explore. Searching takes longer than a single fit.

When to reach for cross-validation and search: cross-validation is worth turning on whenever your dataset isn't
large (so a single test split is noisy), and search is worth it once you're past checking that a pipeline runs at
all and want to see how much tuning helps — expect it to take noticeably longer, since it fits many models instead
of one.

A warning appears if you put a scaling step in front of a tree-based model (random forest, XGBoost): those models
don't need scaling, and it can make the exported model's predictions differ very slightly from the one you trained.
It's safe to ignore, but removing the scaler avoids the difference entirely.

## Running and reading results

Once a pipeline is saved, click its run button (or the "Run" button above its editor) to train it. This queues a
**run**, which you can follow live on its own page: a progress bar and a message describing what's happening
(splitting the data, searching, cross-validating, fitting, exporting) update as the run progresses.

When a run succeeds, its page shows:

- **How many rows** were used for training and testing.
- **Cross-validation metrics** (mean and standard deviation across folds), if you turned cross-validation on.
- **The best hyperparameters** found, if you ran a search.
- **The pipeline that was run**: its data choices, split, steps and model settings, so you always know exactly what
  produced this model, even if you've since changed the saved pipeline.
- **Files**: the trained model and its supporting files, downloadable individually.

If a run fails, the page shows the error message — most often a data problem (for example, too few rows left after
removing those with a missing target, or too few examples of one class).

A succeeded run's model can be evaluated in depth, or used straight away to predict on new data (see below).

## Evaluation

Evaluation answers "how good is this model, and why does it make the predictions it does?" Start one from a
succeeded run ("Evaluate this model"); choose which of the following to compute, then follow its progress live like
a run.

- **Metrics**: for classification, accuracy, weighted F1/precision/recall, Matthews correlation coefficient (MCC)
  and ROC AUC; for regression, R², mean absolute error (MAE) and root mean squared error (RMSE). Shown for both the
  training and test rows, so you can spot overfitting (training metrics much better than test metrics).
- **Plots**: the standard performance pictures for your problem type — for classification, a confusion matrix (and
  its normalised version), ROC curve and precision-recall curve; for regression, predicted-vs-actual, a residuals
  scatter plot and a residuals histogram.
- **Global feature importance** (*permutation* and/or *SHAP*): which features matter most to the model overall,
  across every prediction. **Permutation importance** shuffles one feature at a time and measures how much worse the
  model gets — a feature that matters a lot hurts performance badly when scrambled. **SHAP** (SHapley Additive
  exPlanations) instead attributes each prediction's outcome fairly across the features that contributed to it, then
  averages the size of that contribution per feature. Read the bar chart as "features near the top move the model's
  predictions the most"; the beeswarm plot additionally shows whether high or low values of a feature push
  predictions up or down.
- **Local feature importance** (*LIME* and/or *SHAP*): while global importance gives one number per feature, local
  importance explains *individual* predictions — one value per feature, per selected sample. **LIME** (Local
  Interpretable Model-agnostic Explanations) fits a small, simple model around one prediction to approximate why the
  real model made it. **SHAP** here attributes that one prediction's outcome across its features, the same idea as
  global SHAP but per row. Use this when you want to explain *this particular sample's* result, not just the model
  in general.
- **Ensemble feature importance** (*mean* and/or *majority vote*): combines whichever global methods you ran into a
  single ranking. *Mean* averages each feature's importance across methods; *majority vote* ranks features by each
  method and keeps the rank most methods agree on. Use this when you ran more than one global method and want one
  answer instead of two possibly-disagreeing ones. It needs at least one global method to have run.
- **Fuzzy interpretation**: turns local importance into plain rules, grouped by **context** — for classification,
  each target class; for regression, a handful of named clusters of the target's values (e.g. "very low" through
  "very high"). The output labels every feature's contribution in each context as *low*, *medium* or *high*, and
  lists the most common combinations as rules, e.g. "when the target is *high*, feature A is typically *high* and
  feature B is typically *low*". The "rules by context" table gives one row per feature, showing the context it
  matters most for. Fuzzy interpretation needs at least one local method and one ensemble method to have run, since
  it builds on both.

All of these produce plots and tables you can browse on the evaluation's page, grouped by what they're for
(performance, global importance, local importance, ensemble, fuzzy), and download individually or as part of the
experiment's full archive.

## Predicting on new data

Once you have a succeeded run, you can use its trained model to predict on a fresh batch of data, without
retraining. Go to the experiment's Predict tab, choose the run, and:

1. Click **"Download template CSV"** to get a header-only CSV with exactly the columns the model expects — the ID
   column (if the pipeline has one) followed by every feature column, in order. Fill it in with your new rows.
2. Upload your completed CSV (matched to the model by column name, so order doesn't matter, and extra columns are
   ignored).
3. Click **Predict**. You'll see a preview of the first rows, including the predicted class or value and, for
   classification, a probability for each possible class.

The full result is saved as a downloadable CSV, and past predictions are listed below so you can find them again
later.

## Downloading files and using the model elsewhere

Every file Helix produces — the dataset, EDA plots and tables, a run's trained model and metadata, an evaluation's
plots and tables, and prediction results — is listed in the experiment's Files tab, with a filter and search, and can
be downloaded individually. The "Download everything" link on the Overview and Files tabs bundles the whole
experiment into one zip.

**Models are exported as ONNX** (Open Neural Network Exchange), an open, standard format for trained machine
learning models. The whole pipeline — not just the final model, but also whatever scaling, imputation and
feature-selection steps you added — is bundled into the one `model.onnx` file, so there's nothing extra to
reconstruct: feed it raw feature values and it returns a prediction.

Why this matters: an ONNX model isn't tied to Python or to Helix. You can load it with a small, fast runtime in
many languages and run predictions completely outside Helix — on your own machine, in another application, or as
part of an automated pipeline. A short example in Python, using the `onnxruntime` package:

```python
import numpy as np
import onnxruntime as ort

session = ort.InferenceSession("model.onnx")
input_name = session.get_inputs()[0].name  # "input"

# One row per sample, columns in the same order as metadata.json's feature_columns.
features = np.array([[5.1, 3.5, 1.4, 0.2]], dtype=np.float32)

outputs = session.run(None, {input_name: features})
print(outputs)  # classification: [label, probabilities]; regression: [value]
```

`metadata.json`, downloaded alongside the model, lists the feature columns in the exact order the model expects, and
for classification, the original class names in the order the model's output indices refer to.

ONNX Runtime also has runtimes for other languages if you need to use a model from an application that isn't
Python — for example `Microsoft.ML.OnnxRuntime` for .NET/C#, or `onnxruntime-node` / `onnxruntime-web` for
JavaScript. The model file itself doesn't change between languages; only the runtime library you load it with does.

## Limits

Helix's first version is deliberately narrow in a few ways:

- **No categorical features.** Every feature column must be numeric; a text column can be used as a classification
  target or kept as an ID column, but never as a feature. If your data has categorical features, encode them to
  numbers yourself before uploading (e.g. one-hot or ordinal encoding).
- **One dataset per experiment.** To work with a different dataset, create a new experiment.
- **CSV only**, UTF-8, comma-separated, with a header row, up to 50 MB.
- **No pickled models.** Everything downstream of training — evaluation and prediction — uses the exported ONNX
  model, never the original Python object, so what you evaluate is exactly what you'd run anywhere else.
