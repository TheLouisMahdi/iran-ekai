"""Exploratory challengers on the frozen matched domestic cohort (never auto-promoted)."""
import argparse
import hashlib
import importlib.metadata as metadata
import json
import math
import os
import time
from datetime import datetime, timezone
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from statsmodels.tsa.holtwinters import SimpleExpSmoothing
from statsmodels.tsa.arima.model import ARIMA

from iran_ekai.history import nerkhara

def run(inputs):
    started = time.perf_counter()
    manifest = json.loads(Path("deploy/cloudflare/prediction-models.json").read_text())
    prices = {}
    for target, source in manifest["sources"].items():
        raw = (inputs / (target + ".json")).read_bytes()
        if hashlib.sha256(raw).hexdigest() != source["sha256"]:
            raise ValueError("Expected the frozen input hash for " + target)
        nerkhara(raw, target, source["retrieved"])
        body = json.loads(raw)
        prices[target] = {np.datetime64(date, "D"): float(price) for date, price in body["points"]
                          if date < source["generated"][:10]}
    experiments = []
    for target, series in prices.items():
        others = sorted(set(prices) - {target})
        dates = sorted(series)
        fit_end, validation_end, audit_start = (dates[int(len(dates)*p)] for p in (.50, .65, .80))
        # Estimate local-level smoothing and AR(1) on contiguous observed returns only.
        # Conditional AR forecast is recursive. No chronology is invented across gaps.
        train_run = []
        longest = []
        for index, day in enumerate(dates):
            if day >= fit_end:
                break
            if index and dates[index-1]+1 != day:
                train_run = []
            train_run.append(math.log(series[day]))
            if len(train_run) > len(longest):
                longest = train_run.copy()
        ar = ARIMA(np.diff(longest),order=(1,0,0),trend="n").fit()
        phi = float(ar.arparams[0])
        alpha = float(SimpleExpSmoothing(longest,initialization_method="estimated").fit().params["smoothing_level"])
        for horizon in (1,7,30):
            rows = []
            for day in dates:
                end = day+horizon+1
                if end not in series or any(day-i not in series for i in range(29)):
                    continue
                cross = []
                for identifier in others:
                    peer = prices[identifier]
                    if day not in peer or day-1 not in peer or day-7 not in peer:
                        break
                    cross.extend([math.log(peer[day]/peer[day-1]), math.log(peer[day]/peer[day-7])])
                if len(cross) != 4:
                    continue
                logs=np.log([series[day-i] for i in range(28,-1,-1)])
                d=np.diff(logs)
                x=[d[-1], np.mean(d[-7:]), np.std(d), *cross]
                ets=logs[0]
                for observation in logs[1:]:
                    ets=alpha*observation+(1-alpha)*ets
                rows.append((day,end,x,math.log(series[end]/series[day]),series[day],ets-logs[-1],
                             logs[-1-((7-(horizon+1)%7)%7)]-logs[-1]))
            train=[r for r in rows if r[1]<fit_end]
            validation=[r for r in rows if r[0]>=fit_end and r[1]<validation_end]
            hold=[r for r in rows if r[0]>=audit_start]
            if min(map(len,(train,validation,hold)))<60:
                continue
            X=np.array([r[2] for r in train]); y=np.array([r[3] for r in train])
            models={}
            for name, cols in (("ridge_own",3),("ridge_cross",7)):
                models[name]=(make_pipeline(StandardScaler(),Ridge(alpha=10)).fit(X[:,:cols],y),cols)
            models["gradient_boosting"]=(HistGradientBoostingRegressor(max_iter=40,max_leaf_nodes=7,
                l2_regularization=1,random_state=12).fit(X,y),7)
            folds={}
            for fold, subset in (("selection",validation),("holdout",hold)):
                xx=np.array([r[2] for r in subset]); yy=np.array([r[3] for r in subset]); level=np.array([r[4] for r in subset])
                predictions={k:model.predict(xx[:,:cols]) for k,(model,cols) in models.items()}
                predictions.update(persistence=np.zeros(len(yy)),AR1=xx[:,0]*sum(phi**i for i in range(1,horizon+2)),
                                   ETS=np.array([r[5] for r in subset]),weekly_naive=np.array([r[6] for r in subset]))
                folds[fold]={k:float(np.mean(np.abs(level*(np.exp(pred)-np.exp(yy))))) for k,pred in predictions.items()}
            experiments.append(dict(target=target,horizon=horizon,train=len(train),select=len(validation),n=len(hold),
                peers=others,alpha=alpha,phi=phi,mae_toman=folds,
                selected_on_validation=min(folds["selection"],key=folds["selection"].get)))
    return dict(classification="exploratory retrospective; same holdout inspected in the initial experiment",
                versions={n:metadata.version(n) for n in ("numpy","scikit-learn","statsmodels")},experiments=experiments,
                elapsed_seconds=time.perf_counter()-started)

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--inputs",type=Path,default=Path("build/prediction-input"))
    args=parser.parse_args()
    Path("evidence/prediction-challengers.json").write_text(json.dumps(run(args.inputs),indent=2)+"\n")
