#!/usr/bin/env Rscript
# Write the summaries of the three fits that the aspect-is-not-fixed explorer
# draws. The fits are read as the paper reports them and nothing is refitted.
#
#   Rscript scripts/aspect-is-not-fixed/export_models.R <checkout of aspect-is-not-fixed>
#
# The group-level summary and the expected ratings are computed as in
# analysis/reproduce.ipynb (the code for Figures 1, 2, and 4).
suppressPackageStartupMessages({ library(brms); library(posterior); library(jsonlite); library(readr); library(dplyr) })
src <- commandArgs(TRUE)[1]
out <- file.path("public", "data", "aspect-is-not-fixed", "models.json")
sg <- function(x) signif(x, 5)

groups <- function(path) {
  m <- readRDS(file.path(src, path))
  d <- as_draws_df(m)
  g <- names(VarCorr(m))
  v <- sapply(g, function(k) rowSums(as.matrix(d[, grep(paste0("^sd_", k, "__"), names(d), value = TRUE), drop = FALSE])^2))
  p <- v / (rowSums(v) + pi^2 / 3)
  q <- function(x) sg(unname(quantile(x, c(.5, .025, .975))))
  lapply(setNames(g, g), function(k) list(sd = q(sqrt(v[, k])), share = q(p[, k])))
}
res <- list(cloze = groups("analysis/fits/cloze-latent.rds"),
            proportion = groups("analysis/fits/proportion-latent.rds"))

m <- readRDS(file.path(src, "analysis/fits/similarity.rds"))
d <- as_draws_df(m)
pm <- m$data
raw <- read_csv(file.path(src, "metadata/cache/pair_measures.csv"), show_col_types = FALSE)
tr <- read_csv(file.path(src, "data/data-similarity.csv"), show_col_types = FALSE) %>%
  filter(verb_type != "calibration") %>% inner_join(raw, by = c("sentence1", "sentence2", "verb"))
stopifnot(nrow(tr) == nrow(pm))
grid <- expand.grid(x = seq(min(tr$aspect_match), max(tr$aspect_match), length.out = 41),
                    s = c(0, 1), g = levels(pm$genpair), stringsAsFactors = FALSE)
am <- (grid$x - mean(tr$aspect_match)) / sd(tr$aspect_match)
ss <- (grid$s - mean(tr$p_same_sense)) / sd(tr$p_same_sense)
gp <- contrasts(pm$genpair)[grid$g, 1]
X <- cbind(1, am, ss, gp, am * ss, am * gp, ss * gp)
B <- as.matrix(d[, c("b_Intercept", "b_aspect_match_c", "b_same_sense_c", "b_genpairCBvCC",
                     "b_aspect_match_c:same_sense_c", "b_aspect_match_c:genpairCBvCC", "b_same_sense_c:genpairCBvCC")])
eta <- B %*% t(X)
c0 <- d$cutzero; c1 <- d$cutzero + exp(d$cutone)
p1 <- plogis(eta - c1); pmid <- plogis(eta - c0) - p1
ev <- p1 + pmid * plogis(eta)
grid$y <- sg(colMeans(ev)); grid$lo <- sg(apply(ev, 2, quantile, .025)); grid$hi <- sg(apply(ev, 2, quantile, .975)); grid$x <- sg(grid$x)
res$ratings <- lapply(split(grid, paste(grid$g, grid$s)), function(z)
  list(generality = z$g[1], sense = z$s[1], x = z$x, y = z$y, lo = z$lo, hi = z$hi))
names(res$ratings) <- NULL
write_json(res, out, auto_unbox = TRUE, digits = NA)
cat("wrote", out, "\n"); print(contrasts(pm$genpair))
