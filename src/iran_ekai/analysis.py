"""Small descriptive methods with explicit date alignment and baselines."""

import math
from datetime import timedelta
from decimal import Decimal
from statistics import fmean, stdev

from .economics import simple_return
from .memory import day

NO_CAUSAL = "Descriptive association only. Overlapping news, liquidity, revisions and other drivers may confound it."


def daily_returns(records, max_gap_days=1):
    """Use fractional close-to-close returns, avoiding silent gaps and null values."""
    if type(max_gap_days) is not int or not 1<=max_gap_days<=7:
        raise ValueError("max_gap_days must be between 1 and 7")
    out={}
    previous=None
    for row in sorted(records,key=lambda row:row["period"]):
        d=day(row["period"])
        if previous is not None and d<=previous[0]:
            raise ValueError("return input contains duplicate dates")
        value=row["value"]
        if value is not None and previous and previous[1] is not None and (d-previous[0]).days<=max_gap_days:
            match=simple_return(value,previous[1])
            out[d.isoformat()]=float(match)
        previous=(d,value)
    return out


def _windows(returns,width):
    if type(width) is not int or not 2<=width<=365:
        raise ValueError("window must contain 2 to 365 UTC dates")
    keys=sorted(returns)
    for end in range(width-1,len(keys)):
        group=keys[end-width+1:end+1]
        if (day(group[-1])-day(group[0])).days==width-1:
            yield group[0],group[-1],[returns[k] for k in group]


def rolling_volatility(returns, window):
    return [{"first":lo,"last":hi,"n":len(v),"volatility":stdev(v)}
            for lo,hi,v in _windows(returns,window)]


def _association(pairs):
    n=len(pairs)
    if n<3:
        return {"n":n,"pearson":None,"iid_interval_95":None,"baseline":0.0}
    xs,ys=zip(*pairs)
    ax,ay=fmean(xs),fmean(ys)
    u=[v-ax for v in xs]
    v=[v-ay for v in ys]
    norm=math.sqrt(sum(z*z for z in u)*sum(z*z for z in v))
    r=max(-1.0,min(1.0,sum(p*q for p,q in zip(u,v,strict=True))/norm)) if norm else None
    interval=None
    if n>=12 and r is not None and abs(r)<1:
        center=math.atanh(r)
        width=1.96/math.sqrt(n-3)
        interval=[math.tanh(center-width),math.tanh(center+width)]
    return {"n":n,"pearson":r,"iid_interval_95":interval,"baseline":0.0}


def lead_lag(left,right,max_lag=3):
    """Positive offset pairs left date t with right date t+k."""
    if type(max_lag) is not int or not 0<=max_lag<=30:
        raise ValueError("max_lag must be 0 to 30 days")
    results=[]
    for lag in range(-max_lag,max_lag+1):
        pairs=[]
        for label,lvalue in sorted(left.items()):
            shifted=(day(label)+timedelta(days=lag)).isoformat()
            if shifted in right:
                pairs.append((lvalue,right[shifted]))
        results.append({"lag_calendar_days":lag}|_association(pairs))
    return {"results":results,"uncertainty":"Fisher interval is an IID approximation. It ignores serial dependence and multiple lag searches.",
            "limitations":NO_CAUSAL}


def event_window(observed, baseline, event_date, *, pre=30, post=5, benchmark=None,
                 baseline_benchmark=None):
    """Average pre-event return or market-adjusted mean as a transparent counterfactual."""
    if not 3<=pre<=365 or not 0<=post<=60:
        raise ValueError("event windows are outside supported bounds")
    when=day(event_date)
    def residual(stream, control, key):
        return stream[key] if control is None else stream[key]-control[key]
    if (benchmark is None)!=(baseline_benchmark is None):
        raise ValueError("provide benchmark returns for both windows")
    pre_returns=[residual(baseline,baseline_benchmark,k) for k in sorted(baseline)
                 if when-timedelta(days=pre)<=day(k)<when
                 and (baseline_benchmark is None or k in baseline_benchmark)]
    post_pairs=[(k,residual(observed,benchmark,k)) for k in sorted(observed)
                if when<=day(k)<=when+timedelta(days=post) and (benchmark is None or k in benchmark)]
    # Return at day t compares the previous close with the close for t.
    numbers={"event_date":event_date,"pre_calendar_days":pre,"post_calendar_days":post,
             "baseline_n":len(pre_returns),"post_n":len(post_pairs),
             "baseline_mean":None,"baseline_mean_iid_interval_95":None,
             "abnormal":[],"cumulative_abnormal_return_sum":None,
             "uncertainty":"Normal IID interval for pre-event mean with at least 12 observations. No causal treatment interval.",
             "limitations":NO_CAUSAL}
    if len(pre_returns)<3 or not post_pairs:
        return numbers|{"status":"insufficient_sample"}
    mean=fmean(pre_returns)
    abnormal=[{"period":k,"residual_return":v,"abnormal_return":v-mean} for k,v in post_pairs]
    interval=None
    if len(pre_returns)>=12:
        width=1.96*stdev(pre_returns)/math.sqrt(len(pre_returns))
        interval=[mean-width,mean+width]
    return numbers|{"status":"descriptive","baseline_mean":mean,
                    "baseline_mean_iid_interval_95":interval,"abnormal":abnormal,
                    "cumulative_abnormal_return_sum":sum(r["abnormal_return"] for r in abnormal)}


def regime_changes(returns, window=20, reference=20):
    if not 3<=reference<=250:
        raise ValueError("reference must be 3 to 250 windows")
    vols=rolling_volatility(returns,window)
    results=[]
    prior=None
    for i in range(reference,len(vols)):
        here=vols[i]
        ref=fmean(item["volatility"] for item in vols[i-reference:i])
        state="high" if here["volatility"]>ref else "not_high"
        if state!=prior:
            results.append(here|{"regime":state,"reference_mean":ref,"reference_n":reference})
        prior=state
    return {"changes":results,"window":window,"total_windows":len(vols),
            "baseline":"Mean volatility of preceding complete windows only.",
            "limitations":"Threshold detector. Adjacent windows overlap. Not a structural-break test."}


def analogues(returns, anchor, *, window=14, k=5):
    """Compare earlier nonoverlapping-to-target windows on mean return and volatility."""
    wanted=day(anchor)
    if not 1<=k<=20:
        raise ValueError("k must be 1 to 20")
    windows=[(a,b,fmean(v),stdev(v)) for a,b,v in _windows(returns,window) if day(b)<=wanted]
    target=next((r for r in reversed(windows) if r[1]==anchor),None)
    result={"anchor":anchor,"window":window,"candidate_count":0,"nearest":[],
            "method":"Euclidean distance over mean daily return and volatility, scaled by earlier windows.",
            "limitations":"No forward outcomes or probabilities. Overlap among candidates and regime shifts can affect ranks."}
    if target is None:
        return result|{"status":"insufficient_sample"}
    candidates=[r for r in windows if r[1]<target[0]]
    result["candidate_count"]=len(candidates)
    if len(candidates)<3:
        return result|{"status":"insufficient_sample"}
    scales=[stdev(r[i] for r in candidates) or 1 for i in (2,3)]
    def distance(row):
        return math.hypot(*((row[i+2]-target[i+2])/s for i,s in enumerate(scales)))
    nearest=sorted(candidates,key=lambda row:(distance(row),row[1]))[:k]
    return result|{"status":"descriptive","nearest":[{"first":a,"last":b,"distance":distance((a,b,m,s)),
                 "mean":m,"volatility":s} for a,b,m,s in nearest]}
