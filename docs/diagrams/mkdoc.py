import html
C={"bg":"#FFFFFF","head":"#00684A","emb":"#E8F5EE","ref":"#5C7CA8","ts":"#FFF4E5","tsh":"#C77700","mut":"#5C6C75"}
def doc(name, sub, lines, ts=False, hc=None):
    hc = hc or (C["tsh"] if ts else C["head"])
    rows=[]
    for ln in lines:
        indent=len(ln)-len(ln.lstrip(' ')); t=ln.strip()
        note=''
        if '  //' in t: t,note=t.split('  //',1)
        bg = C["emb"] if t.startswith('§') else C["bg"]
        t=t.lstrip('§')
        color = C["ref"] if '→' in t else "#1C2D38"
        cell=f'<FONT FACE="DejaVu Sans Mono" POINT-SIZE="11" COLOR="{color}">{"&#160;"*indent}{html.escape(t)}</FONT>'
        if note: cell+=f'<FONT FACE="Inter" POINT-SIZE="10" COLOR="{C["mut"]}">&#160;&#160;{html.escape(note.strip())}</FONT>'
        rows.append(f'<TR><TD ALIGN="LEFT" BGCOLOR="{bg}">{cell}</TD></TR>')
    return f'''<<TABLE BORDER="1" CELLBORDER="0" CELLSPACING="0" CELLPADDING="3" COLOR="{hc}" BGCOLOR="white">
<TR><TD ALIGN="LEFT" BGCOLOR="{hc}"><FONT FACE="Inter" POINT-SIZE="13" COLOR="white"><B>{name}</B></FONT><FONT FACE="Inter" POINT-SIZE="10" COLOR="white">&#160;&#160;{html.escape(sub)}</FONT></TD></TR>
{''.join(rows)}</TABLE>>'''
N={}
N['users']=doc("users","one per person",[
"_id, authId, role","sharedKeyAllowed: true",
"§profiles: [  // embedded, a few per user",
"§  { languageId: \"es-ES\",","§    cefrLevel: \"B1\",","§    gamification: { on, xp, streak, freezes },","§    fsrsParams: {...} } ]",
"§usage: { month: \"2026-12\",  // computed pattern","§  costUsd: 3.41, budgetUsd: 10 }"])
N['cards']=doc("cards","one per learner × item",[
"_id, userId → users, languageId","itemType: \"lemma\" | \"grammar\"","itemId → lexemes / curriculum_nodes",
"§item: { lemma: \"tener\",  // extended reference","§  translation: \"to have\", pos: \"VERB\" }",
"§fsrs: { state, stability,","§  difficulty, due, reps, lapses }",
"index { userId, languageId, fsrs.due }"])
N['review_logs']=doc("review_logs","time-series",[
"ts: ISODate(...)  // timeField","§meta: { userId, languageId,  // metaField","§  cardId → cards }","rating: 3, verdict: \"minor\"","errorType: \"gender_agreement\""],ts=True)
N['usage_events']=doc("usage_events","time-series",[
"ts: ISODate(...)","§meta: { userId → users,","§  feature: \"grading\", model }","inputTokens, outputTokens","costUsd"],ts=True)
N['languages']=doc("languages","registry, shared",[
"_id: \"pt-PT\"","lemmatizer: \"pt_core_news_sm\"","§variantRules: { forbidden: [\"ônibus\", ...],","§  judgePrompt: \"...\" }","enabled: true"])
N['lexemes']=doc("lexemes","dictionary, shared",[
"languageId, lemma, pos","frequencyRank: 312","§translations: [\"to have\", ...]","index { languageId, lemma }  // collation strength 1"])
N['articles']=doc("articles","shared corpus",[
"languageId, sourceUrl, title","text: \"...\"  // autoEmbed field","lemmas: [\"tener\", \"casa\", ...]","§analysis: { cefr: \"B1\",","§  topics: [\"football\"] }","search index (lucene.spanish)"])
N['sentences']=doc("sentences","for example sentences",[
"articleId → articles","languageId","text: \"Tuvimos que ...\"","lemmas: [...]  // multikey index"])
N['exercises']=doc("exercises","article exercise cache",[
"sourceId → articles","type: \"cloze\", level: \"B1\"","§payload: { prompt, answer }","§validation: { passed, reasons }","expiresAt  // TTL index"])
N['curriculum_nodes']=doc("curriculum_nodes","prerequisite graph",[
"_id, languageId","kind: \"grammar\" | \"theme\"","cefrLevel: \"A1\"","prerequisites: [ids → curriculum_nodes]  // $graphLookup"])
N['lessons']=doc("lessons","shared, generated once",[
"nodeId → curriculum_nodes, languageId","§content: { intro, examples }","§exercises: [  // embedded, bounded","§  { type, prompt, answer } ]","§validation: { passed, variant: \"pt-PT\" }"])
out=['digraph G { graph [rankdir=LR, nodesep=0.4, ranksep=0.8, pad=0.3, fontname="Inter", fontsize=14, labelloc=t, newrank=true]; node [shape=plain]; edge [color="#5C7CA8", style=dashed, arrowsize=0.7, fontname="Inter", fontsize=10, fontcolor="#5C6C75"];']
groups=[("Per learner",["users","cards","review_logs"]),("Shared content",["articles","sentences","exercises"]),("Beginner path",["curriculum_nodes","lessons"]),("Shared config",["languages","lexemes"]),("Metering",["usage_events"])]
for i,(g,ns) in enumerate(groups):
    out.append(f'subgraph cluster_{i} {{ label="{g}"; style="rounded,filled"; fillcolor="#FAFAF7"; color="#B8C4C2"; fontname="Inter"; fontsize=14;')
    for n in ns: out.append(f'{n} [label={N[n]}];')
    out.append('}')
E=[("cards","users"),("review_logs","cards"),("cards","lexemes"),("cards","curriculum_nodes"),("sentences","articles"),("exercises","articles"),("lessons","curriculum_nodes"),("usage_events","users"),("users","languages")]
for a,b in E: out.append(f'{a} -> {b};')
out.append('curriculum_nodes -> curriculum_nodes [label="prerequisites"];')
out.append('legend [label=<<TABLE BORDER="0" CELLSPACING="2"><TR><TD BGCOLOR="#E8F5EE" WIDTH="18"> </TD><TD ALIGN="LEFT"><FONT FACE="Inter" POINT-SIZE="11">embedded object or array</FONT></TD></TR><TR><TD><FONT COLOR="#5C7CA8">- -&gt;</FONT></TD><TD ALIGN="LEFT"><FONT FACE="Inter" POINT-SIZE="11">reference to another collection</FONT></TD></TR><TR><TD BGCOLOR="#C77700" WIDTH="18"> </TD><TD ALIGN="LEFT"><FONT FACE="Inter" POINT-SIZE="11">time-series collection</FONT></TD></TR></TABLE>>];')
out.append('}')
open('07-data-model.dot','w').write('\n'.join(out))
