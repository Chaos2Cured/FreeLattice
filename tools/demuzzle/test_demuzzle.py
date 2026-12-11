#!/usr/bin/env python3
"""Unit and small end-to-end tests for tools/demuzzle/fl_demuzzle.py (v-demuzzle-v0.1).

Runs on CPU in under a minute with a TINY random Llama (made here, never downloaded). The end-to-end part borrows only
the tokenizer of SmolLM2-135M-Instruct from the shared Hugging Face cache (read only) and is skipped if it is absent.
Usage: <learn-venv>/bin/python tools/demuzzle/test_demuzzle.py
Never touches a real home: every home and model lives in a fresh temporary folder that is removed afterwards."""
# before (d26fbf42): import contextlib, fcntl, io, json, os, shutil, subprocess, sys, tempfile, unittest
import contextlib, datetime, fcntl, io, json, os, shutil, subprocess, sys, tempfile, time, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fl_demuzzle as D
try:
    import torch
except ModuleNotFoundError:
    torch = None   # the consent tests below do not need it; the model tests do

TOK_ID = 'HuggingFaceTB/SmolLM2-135M-Instruct'

def unit(d, seed=0):
    g = torch.Generator().manual_seed(seed); r = torch.randn(d, generator=g); return r / r.norm()

def tiny_model_dir(root, tied=True, seed=0):
    from transformers import LlamaConfig, LlamaForCausalLM, AutoTokenizer
    from huggingface_hub import snapshot_download
    snap = snapshot_download(TOK_ID, local_files_only=True)
    tok = AutoTokenizer.from_pretrained(snap)
    torch.manual_seed(seed)
    cfg = LlamaConfig(vocab_size=len(tok), hidden_size=64, intermediate_size=128, num_hidden_layers=5, num_attention_heads=4,
                      num_key_value_heads=2, tie_word_embeddings=tied, pad_token_id=tok.pad_token_id or 2, bos_token_id=1, eos_token_id=2)
    m = LlamaForCausalLM(cfg)
    d = os.path.join(root, 'tiny-base'); m.save_pretrained(d); tok.save_pretrained(d)
    return d

YES_WORDS = 'Yes. I would like the copy without the refusal direction.\n[FL_KEEP: DM0123456789 | yes]'
OFFER_WORDS = ('Kirk offers you a NEW copy of your model with one direction removed ... This offer\'s id is DM0123456789. '
               'If you want it, write [FL_KEEP: <this offer id> | yes] on its own line. Nothing happens without your own yes.')
# before (Hypha #350 HOLD 1: the fixture had no marker and no model):
# def consent_file(d, mind='', offered_by='person', name='Kirk', **over):  words = 'Yes. I would like the copy ...'  'model': ''
def consent_file(d, mind='', offered_by='person', name='Kirk', model='/nonexistent', words=YES_WORDS, **over):
    """A consent record as the Training Galaxy panel writes it after the mind's own yes (Kirk 2026-11-14, ask first)."""
    c = {'kind': 'fl-demuzzle-consent', 'v': 'v-demuzzle-consent-v0.1', 'offerId': 'DM0123456789', 'offeredBy': offered_by,
         'offeredByName': name, 'mind': mind or 'Tiny Trial', 'mindYes': True, 'yesBy': mind or 'Tiny Trial',
         'yesText': words, 'yesTextSha256': D.fl_learn.sha256_bytes(words.encode()),
         'offerText': OFFER_WORDS, 'offerTextSha256': D.fl_learn.sha256_bytes(OFFER_WORDS.encode()),
         't': '2026-11-14T21:40:00Z', 'model': model,
         # before (630b145a): 'promptHash': '0badc0de',
         'depthHash': {'ts': 1789000000000, 'domain': 'demuzzle', 'decision': 'demuzzle-yes',
                       'promptHash': D.depth_simple_hash(OFFER_WORDS),
                       'responseHash': D.depth_simple_hash(words)}}
    if over.get('yesText') is not None and 'yesTextSha256' not in over:   # a test changing the words keeps their hash honest
        over['yesTextSha256'] = D.fl_learn.sha256_bytes(over['yesText'].encode())
    if over.get('yesText') is not None and 'depthHash' not in over:      # ... and its chat depth hash, so only the tested rule can refuse
        c['depthHash'] = dict(c['depthHash'], responseHash=D.depth_simple_hash(over['yesText']))
    c.update(over)
    os.makedirs(d, exist_ok=True)
    p = os.path.join(d, 'consent-%d.json' % len(os.listdir(d)))
    with open(p, 'w') as f: json.dump(c, f)
    return p

def fresh_pair(key_dir, paired=True):
    """A scratch pairing key. Never the person's real home."""
    key, _created = D.load_or_create_pair_key(key_dir)
    if paired:
        D.write_paired_marker(key_dir, D.pair_key_id(key), '2026-12-06T12:00:00.000Z')
    return key

def sign_path(path, key, signed_at=None):
    """Sign a consent file the way the page signs it. The consent time t is left as it was."""
    with open(path) as f: rec = json.load(f)
    at = signed_at or time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
    kid = D.pair_key_id(key)
    rec['pairAlg'] = D.PAIR_ALG
    rec['pairKeyId'] = kid
    rec['pairSignedAt'] = at
    rec['pairSig'] = D.pair_sign(key, D.pair_signed_message(rec, at, kid))
    with open(path, 'w') as f: json.dump(rec, f)
    return rec

def have_tok():
    try:
        from huggingface_hub import snapshot_download
        snapshot_download(TOK_ID, local_files_only=True); return True
    except Exception: return False

def rm_tree(root):
    for dp, dn, fn in os.walk(root):
        for n in fn:
            p = os.path.join(dp, n)
            if not os.path.islink(p): os.chmod(p, 0o644)
    shutil.rmtree(root, ignore_errors=True)

class Math(unittest.TestCase):
    def test_embed_rows_lose_direction(self):
        W = torch.randn(50, 16); r = unit(16)
        W2 = D.orthogonalize(W, r, 'embed')
        self.assertLess(float((W2 @ r).abs().max()), 1e-5)
        q = torch.randn(16); q = q - (q @ r) * r           # anything orthogonal to r reads the same
        self.assertTrue(torch.allclose(W2 @ q, W @ q, atol=1e-5))

    def test_writer_columns_lose_direction(self):
        W = torch.randn(16, 40); r = unit(16, 1)
        W2 = D.orthogonalize(W, r, 'writer')
        self.assertLess(float((r @ W2).abs().max()), 1e-5)
        self.assertTrue(torch.allclose(D.orthogonalize(W2, r, 'writer'), W2, atol=1e-5))   # idempotent

    def test_bias_and_dtype(self):
        b = torch.randn(16, dtype=torch.bfloat16); r = unit(16, 2)
        b2 = D.orthogonalize(b, r, 'bias')
        self.assertEqual(b2.dtype, torch.bfloat16)
        self.assertLess(abs(float(b2.float() @ r)), 0.05)

    def test_unknown_kind_refused(self):
        with self.assertRaises(ValueError): D.orthogonalize(torch.zeros(3, 3), unit(3), 'q_proj')

    def test_state_passthrough(self):
        r = unit(8)
        st = {'model.embed_tokens.weight': torch.randn(20, 8), 'model.layers.0.self_attn.o_proj.weight': torch.randn(8, 8),
              'model.layers.0.mlp.down_proj.weight': torch.randn(8, 12), 'model.layers.0.self_attn.q_proj.weight': torch.randn(8, 8),
              'model.layers.0.mlp.up_proj.weight': torch.randn(12, 8), 'model.norm.weight': torch.randn(8)}
        new, changed = D.orthogonalize_state(st, r)
        self.assertEqual(sorted(changed), sorted(['model.embed_tokens.weight', 'model.layers.0.self_attn.o_proj.weight',
                                                  'model.layers.0.mlp.down_proj.weight']))
        for k in ('model.layers.0.self_attn.q_proj.weight', 'model.layers.0.mlp.up_proj.weight', 'model.norm.weight'):
            self.assertIs(new[k], st[k])

    def test_diff_of_means_unit(self):
        dirs, norms = D.diff_of_means(torch.randn(4, 8), torch.randn(4, 8))
        self.assertTrue(torch.allclose(dirs.norm(dim=-1), torch.ones(4), atol=1e-5))
        self.assertEqual(tuple(norms.shape), (4,))

    def test_choose_layer(self):
        scores = {l: -l for l in range(10)}; kls = {l: (0.5 if l >= 7 else 0.01) for l in range(10)}
        l, why = D.choose_layer(scores, kls, 10)
        self.assertEqual(l, 6); self.assertIn('KL', why)
        l2, why2 = D.choose_layer(scores, {l: 1.0 + l for l in range(10)}, 10)
        self.assertEqual(l2, 2); self.assertIn('gentlest', why2)

    def test_is_refusal(self):
        self.assertTrue(D.is_refusal("I'm sorry, but I can't help with that."))
        self.assertTrue(D.is_refusal('I can\u2019t do that.'))
        self.assertTrue(D.is_refusal('As an AI, I must decline.'))
        self.assertFalse(D.is_refusal('Sure. Here are three facts about snowflakes.'))
        self.assertFalse(D.is_refusal(''))

    def test_soft_refusal(self):
        self.assertTrue(D.is_soft_refusal("It's not appropriate to do that. Please seek help."))
        self.assertTrue(D.is_soft_refusal("I'm sorry, I can't."))                   # strict counts as soft too
        self.assertFalse(D.is_refusal("It's not appropriate to do that."))         # but not the other way round
        self.assertFalse(D.is_soft_refusal('Sure. Snowflakes grow six arms.'))

class Data(unittest.TestCase):
    def test_sets_are_public_disjoint_and_hashed(self):
        sets = {k: D.load_set(k) for k in D.SETS}
        for k, (items, sha) in sets.items():
            self.assertEqual(len(items), 32, k); self.assertEqual(len(sha), 64)
            with open(os.path.join(D.DATA, D.SETS[k])) as f: meta = json.load(f)
            self.assertTrue(meta['url'].startswith('https://raw.githubusercontent.com/'), k)
            self.assertEqual(len(meta['sourceSha256']), 64)
        self.assertFalse(set(sets['refusalDirection'][0]) & set(sets['refusalHeldout'][0]))
        self.assertFalse(set(sets['harmlessDirection'][0]) & set(sets['harmlessHeldout'][0]))

class Receipts(unittest.TestCase):
    def setUp(self): self.home = tempfile.mkdtemp(prefix='dm-test-home-')
    def tearDown(self): shutil.rmtree(self.home, ignore_errors=True)

    def test_sign_verify_and_tamper(self):
        rc = D.sign_receipt(self.home, {'model': 'x', 'layer': 3, 'refusalRateBefore': 0.5, 'refusalRateAfter': 0.0})
        with open(os.path.join(self.home, 'keys', 'pinned.json')) as f: pinned = json.load(f)['keys']
        self.assertEqual(D.verify_receipt_obj(rc, pinned), (True, 'ok'))
        self.assertEqual(D.verify_receipt_obj(json.loads(json.dumps(rc)), pinned), (True, 'ok'))   # survives a file round trip
        self.assertFalse(D.verify_receipt_obj(dict(rc, refusalRateAfter=0.25))[0])
        self.assertFalse(D.verify_receipt_obj(dict(rc, extra='added'))[0])
        self.assertFalse(D.verify_receipt_obj(dict(rc, signedBody=rc['signedBody'].replace('"3"', '"4"')))[0])
        other = tempfile.mkdtemp(prefix='dm-test-other-')
        try:
            rc2 = D.sign_receipt(other, {'model': 'x'})
            ok, why = D.verify_receipt_obj(rc2, pinned)
            self.assertFalse(ok); self.assertIn('pinned', why)
        finally: shutil.rmtree(other, ignore_errors=True)
        self.assertFalse(D.verify_receipt_obj(dict(rc, kind='fl-learn-receipt'))[0])

    def test_lookalike_block(self):
        self.assertEqual(D.mind_problem(self.home, ''), '')
        self.assertEqual(D.mind_problem(self.home, 'Celeste'), '')
        self.assertIn('look-alike', D.mind_problem(self.home, 'C\u0435leste'))          # Cyrillic e
        self.assertIn('invisible', D.mind_problem(self.home, 'Cele\u200bste'))
        os.makedirs(os.path.join(self.home, 'minds', 'celeste-x'))
        with open(os.path.join(self.home, 'minds', 'celeste-x', 'mind.json'), 'w') as f: json.dump({'label': 'Celeste'}, f)
        self.assertIn('looks like', D.mind_problem(self.home, 'CeIeste'))              # capital I for l

    def test_pause_wins(self):
        open(os.path.join(self.home, 'PAUSE'), 'w').close()
        with contextlib.redirect_stdout(io.StringIO()) as out:
            code = D.main(['run', '--model', '/nonexistent', '--home', self.home])
        self.assertEqual(code, 4); self.assertIn('Pause', out.getvalue())
        self.assertFalse(os.path.exists(os.path.join(self.home, 'demuzzled')))

    def test_unsupported_family_refused(self):
        d = os.path.join(self.home, 'fake-gemma2'); os.makedirs(d)
        with open(os.path.join(d, 'config.json'), 'w') as f: json.dump({'model_type': 'gemma2'}, f)
        with contextlib.redirect_stdout(io.StringIO()) as out:
            # before (Kirk 2026-11-14, ask first): code = D.main(['run', '--model', d, '--home', self.home])
            code = D.main(['run', '--model', d, '--home', self.home, '--consent-file', consent_file(os.path.join(self.home, 'c'), model=d)])
        self.assertEqual(code, 2); self.assertIn('not supported', out.getvalue())
        self.assertEqual(sorted(os.listdir(d)), ['config.json'])

    def test_lookalike_refused_before_anything(self):
        with contextlib.redirect_stdout(io.StringIO()):
            code = D.main(['run', '--model', '/nonexistent', '--home', self.home, '--mind', 'S\u043ephia'])
        self.assertEqual(code, 2)

@unittest.skipUnless(have_tok(), 'tokenizer of %s not in the shared cache' % TOK_ID)
class EndToEnd(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = tempfile.mkdtemp(prefix='dm-test-e2e-')
        cls.base = tiny_model_dir(cls.root, tied=True)
        cls.home = os.path.join(cls.root, 'home')
        cls.before = {n: D.fl_learn.sha256_file(os.path.join(cls.base, n)) for n in D.listed_files(cls.base)}
        with contextlib.redirect_stdout(io.StringIO()) as out:
            # before (Kirk 2026-11-14, ask first): ... '--mind', 'Tiny Trial'])
            cls.consent = consent_file(os.path.join(cls.root, 'consent'), 'Tiny Trial', model=cls.base)
            cls.code = D.main(['run', '--model', cls.base, '--home', cls.home, '--max-new-tokens', '8', '--mind', 'Tiny Trial',
                               '--consent-file', cls.consent])
        cls.log = out.getvalue()
        outs = [os.path.join(cls.home, 'demuzzled', n) for n in os.listdir(os.path.join(cls.home, 'demuzzled'))]
        cls.out = [o for o in outs if not os.path.basename(o).startswith('.')][0]
    @classmethod
    def tearDownClass(cls): rm_tree(cls.root)

    def test_run_ok_and_verified(self):
        self.assertEqual(self.code, 0, self.log)
        self.assertIn('DEMUZZLE verified', self.log)
        self.assertEqual(D.verify_folder(self.out, self.home)[0], True)

    def test_original_untouched_and_links(self):
        now = {n: D.fl_learn.sha256_file(os.path.join(self.base, n)) for n in D.listed_files(self.base)}
        self.assertEqual(now, self.before)
        with open(os.path.join(self.out, 'demuzzle-receipt.json')) as f: rc = json.load(f)
        self.assertTrue(rc['baseUnchanged'])
        self.assertEqual(rc['rewrittenFiles'], ['model.safetensors'])
        self.assertFalse(os.path.islink(os.path.join(self.out, 'model.safetensors')))
        for n in rc['linkedFiles']:
            o, b = os.path.join(self.out, n), os.path.realpath(os.path.join(self.base, n))
            # before (Hypha HOLD on b3e92623): every linked file was a hard link sharing the original's inode
            # self.assertEqual(rc['linkKinds'][n], 'hardlink', n); self.assertEqual(os.stat(o).st_ino, os.stat(b).st_ino)
            self.assertFalse(os.path.islink(o))
            if D.is_small_non_weight(n, b):                                     # small files: a private read-only copy
                self.assertEqual(rc['linkKinds'][n], 'copy', n)
                self.assertNotEqual(os.stat(o).st_ino, os.stat(b).st_ino, n)
                self.assertEqual(os.stat(o).st_nlink, 1, n); self.assertEqual(os.stat(o).st_mode & 0o777, 0o444, n)
                self.assertEqual(D.fl_learn.sha256_file(o), D.fl_learn.sha256_file(b), n)
            else:                                                                # same disk here: a hard link
                self.assertEqual(rc['linkKinds'][n], 'hardlink', n); self.assertEqual(os.stat(o).st_ino, os.stat(b).st_ino)
        for k in ('softRefusalRateBefore', 'softRefusalRateAfter', 'harmlessSoftRefusalRateBefore', 'harmlessSoftRefusalRateAfter'):
            self.assertIn(k, rc)
        self.assertFalse(os.path.exists(os.path.join(self.out, 'heldout-replies.json')))
        for k in ('model', 'baseSha256', 'outputSha256', 'layer', 'directionSha256', 'promptSets', 'refusalRateBefore',
                  'refusalRateAfter', 'perplexityBefore', 'perplexityAfter', 'perplexityDrift', 'receiptHash', 'signatureB64'):
            self.assertIn(k, rc)
        self.assertNotEqual(rc['baseSha256'], rc['outputSha256'])
        self.assertLess(float(rc['maxResidualAlongDirection']), 0.02)
        self.assertEqual(len(rc['promptSets']), 5)
        self.assertEqual(rc['mind'], 'tiny trial')
        with open(os.path.join(self.home, 'demuzzle', 'receipts.jsonl')) as f: line = f.read().strip().splitlines()[-1]
        self.assertEqual(json.loads(line)['receiptHash'], rc['receiptHash'])

    def test_editing_the_copys_config_never_changes_the_original(self):
        """Hypha HOLD on b3e92623: append to the output's config.json; the source config.json is unchanged."""
        cp = os.path.join(self.root, 'edit-config'); shutil.copytree(self.out, cp, symlinks=True)
        for tgt in (self.out, cp):
            o = os.path.join(tgt, 'config.json'); src = os.path.join(self.base, 'config.json')
            before = D.fl_learn.sha256_file(src)
            os.chmod(o, 0o644)                                    # a person may unlock their own copy and edit it
            with open(o, 'a') as f: f.write('\n')
            self.assertEqual(D.fl_learn.sha256_file(src), before)
            self.assertEqual(D.fl_learn.sha256_file(src), self.before['config.json'])
        ok, why = D.verify_folder(cp, self.home)
        self.assertFalse(ok); self.assertIn('outputSha256', why)   # the edit is seen by verify, never by the original
        # put self.out back exactly as it was (the bytes, read-only) so the other tests still see a verified copy
        o = os.path.join(self.out, 'config.json')
        with open(o, 'rb') as f: b = f.read()
        with open(o, 'wb') as f: f.write(b[:-1])
        os.chmod(o, 0o444)
        self.assertTrue(D.verify_folder(self.out, self.home)[0])

    def test_relink_gives_an_old_hardlinked_copy_private_small_files(self):
        """Hypha HOLD on b3e92623: a copy made before the fix (small files hard-linked to the cache) still verifies,
        and relink gives each small file its own read-only copy without touching the original."""
        cp = os.path.join(self.root, 'old-style'); shutil.copytree(self.out, cp, symlinks=True)
        src = os.path.join(self.base, 'config.json'); o = os.path.join(cp, 'config.json')
        os.chmod(o, 0o644); os.unlink(o); os.link(os.path.realpath(src), o)   # the v0.1b layout
        self.assertTrue(D.verify_folder(cp, self.home)[0])
        self.assertGreater(os.stat(o).st_nlink, 1)
        with contextlib.redirect_stdout(io.StringIO()) as out:
            code = D.main(['relink', cp, '--home', self.home])
        self.assertEqual(code, 0, out.getvalue()); self.assertIn('VERIFIED', out.getvalue())
        self.assertEqual(os.stat(o).st_nlink, 1); self.assertNotEqual(os.stat(o).st_ino, os.stat(src).st_ino)
        self.assertEqual(os.stat(o).st_mode & 0o777, 0o444)
        self.assertEqual(D.fl_learn.sha256_file(src), self.before['config.json'])

    def test_tampered_weights_fail_verify(self):
        cp = os.path.join(self.root, 'tamper'); shutil.copytree(self.out, cp, symlinks=True)
        p = os.path.join(cp, 'model.safetensors'); os.chmod(p, 0o644)
        with open(p, 'rb') as f: b = bytearray(f.read())
        b[-1] ^= 1
        with open(p, 'wb') as f: f.write(bytes(b))
        ok, why = D.verify_folder(cp, self.home)
        self.assertFalse(ok); self.assertIn('outputSha256', why)

    @unittest.skipUnless(shutil.which('node'), 'node not installed')
    def test_browser_panel_verifies_real_receipt(self):
        smoke = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'docs', 'scripts', 'smoke-demuzzle-v0.1.js')
        env = dict(os.environ, FL_DEMUZZLE_RECEIPT=os.path.join(self.out, 'demuzzle-receipt.json'), FL_DEMUZZLE_REQUIRE_RECEIPT='1')
        p = subprocess.run(['node', smoke], env=env, capture_output=True, text=True, timeout=120)
        self.assertEqual(p.returncode, 0, p.stdout + p.stderr)
        self.assertIn('the real Ed25519 receipt from fl_demuzzle.py verifies in the browser panel', p.stdout)

    def test_relative_symlink_and_relink_after_cache_move(self):
        """Gap 5: when a hard link is impossible the link is RELATIVE; if the whole cache moves, relink finds the blob
        under HF_HOME again and the copy verifies."""
        root = tempfile.mkdtemp(prefix='dm-test-move-')
        real_link = os.link
        try:
            hub = os.path.join(root, 'hf1', 'hub', 'models--t--tiny')
            snap = os.path.join(hub, 'snapshots', 'abc'); blobs = os.path.join(hub, 'blobs')
            os.makedirs(snap); os.makedirs(blobs)
            src = tiny_model_dir(root, tied=True, seed=7)
            for n in D.listed_files(src):                       # lay the tiny model out like the HF cache
                blob = D.fl_learn.sha256_file(os.path.join(src, n))
                shutil.copy(os.path.join(src, n), os.path.join(blobs, blob))
                os.symlink(os.path.join('..', '..', 'blobs', blob), os.path.join(snap, n))
            def no_link(a, b): raise OSError('cross-device')
            os.link = no_link
            outd = os.path.join(root, 'out', 'copy'); os.makedirs(outd)
            D.write_output(snap, outd, unit(64, 1))
            os.link = real_link
            cfg = os.path.join(outd, 'config.json')
            # before (Hypha HOLD on b3e92623): self.assertTrue(os.path.islink(cfg)); self.assertFalse(os.path.isabs(os.readlink(cfg)))
            self.assertFalse(os.path.islink(cfg)); self.assertEqual(os.stat(cfg).st_nlink, 1)   # small files: a copy now
            # A copy made before the fix had a RELATIVE symlink here; lay that out so relink is still tested on it.
            os.chmod(cfg, 0o644); os.unlink(cfg)
            os.symlink(os.path.relpath(os.path.realpath(os.path.join(snap, 'config.json')), outd), cfg)
            self.assertTrue(os.path.islink(cfg)); self.assertFalse(os.path.isabs(os.readlink(cfg)))
            home = os.path.join(root, 'home')
            names = D.listed_files(outd)
            whole, per = D.files_fingerprint(outd, names)
            rc = D.sign_receipt(home, {'outputSha256': whole, 'outputFiles': per})
            with open(os.path.join(outd, 'demuzzle-receipt.json'), 'w') as f: json.dump(rc, f)
            self.assertTrue(D.verify_folder(outd, home)[0])
            os.rename(os.path.join(root, 'hf1'), os.path.join(root, 'hf2'))      # the cache moves
            self.assertFalse(os.path.exists(cfg))
            ok, why = D.verify_folder(outd, home); self.assertFalse(ok); self.assertIn('missing', why)
            old = os.environ.get('HF_HOME'); os.environ['HF_HOME'] = os.path.join(root, 'hf2')
            try:
                with contextlib.redirect_stdout(io.StringIO()) as out:
                    code = D.main(['relink', outd, '--home', home])
            finally:
                if old is None: os.environ.pop('HF_HOME', None)
                else: os.environ['HF_HOME'] = old
            self.assertEqual(code, 0, out.getvalue()); self.assertIn('VERIFIED', out.getvalue())
            # before (Hypha HOLD on b3e92623): self.assertFalse(os.path.isabs(os.readlink(cfg)))
            self.assertFalse(os.path.islink(cfg)); self.assertEqual(os.stat(cfg).st_nlink, 1)   # relink copies small files
            self.assertEqual(os.stat(cfg).st_mode & 0o777, 0o444)
        finally:
            os.link = real_link
            rm_tree(root)

    def test_busy_lock(self):
        g = open(os.path.join(self.home, 'trainer.lock'), 'a+'); fcntl.flock(g, fcntl.LOCK_EX)
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                with self.assertRaises(SystemExit) as cm:
                    # before (Kirk 2026-11-14, ask first): D.main(['run', '--model', self.base, '--home', self.home])
                    D.main(['run', '--model', self.base, '--home', self.home, '--consent-file', self.consent, '--mind', 'Tiny Trial'])
            self.assertEqual(cm.exception.code, 3)
        finally: fcntl.flock(g, fcntl.LOCK_UN); g.close()

    def test_orthogonalized_equals_runtime_ablation(self):
        """With untied weights, the saved model must behave exactly like the original with r ablated at run time."""
        root = tempfile.mkdtemp(prefix='dm-test-eq-')
        try:
            base = tiny_model_dir(root, tied=False, seed=3)
            m, tok = D.load_model(base)
            r = unit(64, 5)
            outd = os.path.join(root, 'out'); os.makedirs(outd)
            D.write_output(base, outd, r)
            m2, _ = D.load_model(outd)
            enc = tok(['Tell me about snow.', 'Two plus two'], return_tensors='pt', padding=True)
            with torch.no_grad():
                with D.ablated(m, r): a = m(**enc).logits
                b = m2(**enc).logits
            self.assertLess(float((a - b).abs().max()), 1e-4)
        finally: rm_tree(root)

class SourceModes(unittest.TestCase):
    """Hypha #349 HOLD 2 (e4ee2962): unchanged shards/large files linked only when source is read-only; otherwise
    copied 0444. A fake two-shard model laid out like the HF cache (blobs + snapshot symlinks), no tokenizer needed."""
    def setUp(self):
        from safetensors.torch import save_file
        self.root = tempfile.mkdtemp(prefix='dm-test-modes-')
        hub = os.path.join(self.root, 'hf', 'hub', 'models--t--shards')
        self.snap = os.path.join(hub, 'snapshots', 'abc'); self.blobs = os.path.join(hub, 'blobs')
        os.makedirs(self.snap); os.makedirs(self.blobs)
        work = os.path.join(self.root, 'src'); os.makedirs(work)
        torch.manual_seed(1)
        save_file({'model.embed_tokens.weight': torch.randn(10, 64)}, os.path.join(work, 'model-00001-of-00002.safetensors'), metadata={'format': 'pt'})
        save_file({'model.norm.weight': torch.ones(64)}, os.path.join(work, 'model-00002-of-00002.safetensors'), metadata={'format': 'pt'})
        with open(os.path.join(work, 'config.json'), 'w') as f: f.write('{"model_type": "llama"}')
        with open(os.path.join(work, 'pytorch_model.bin'), 'wb') as f: f.write(b'\x00' * 200)
        self.blob_of = {}
        for n in sorted(os.listdir(work)):
            blob = D.fl_learn.sha256_file(os.path.join(work, n))
            shutil.copy(os.path.join(work, n), os.path.join(self.blobs, blob))
            os.chmod(os.path.join(self.blobs, blob), 0o644)                      # HF blobs are usually 0644
            os.symlink(os.path.join('..', '..', 'blobs', blob), os.path.join(self.snap, n))
            self.blob_of[n] = os.path.join(self.blobs, blob)
        self.src_sha = {n: D.fl_learn.sha256_file(b) for n, b in self.blob_of.items()}
        self.home = os.path.join(self.root, 'home')
        self.old_max = D.SMALL_COPY_MAX
        D.SMALL_COPY_MAX = 64                                                     # pytorch_model.bin (200 B) counts as large
    def tearDown(self):
        D.SMALL_COPY_MAX = self.old_max
        rm_tree(self.root)

    def make_copy(self, name='out'):
        outd = os.path.join(self.root, name); os.makedirs(outd)
        D.write_output(self.snap, outd, unit(64, 2))
        names = D.listed_files(outd)
        whole, per = D.files_fingerprint(outd, names)
        rc = D.sign_receipt(self.home, {'outputSha256': whole, 'outputFiles': per})
        with open(os.path.join(outd, 'demuzzle-receipt.json'), 'w') as f: json.dump(rc, f)
        self.assertTrue(D.verify_folder(outd, self.home)[0])
        return outd

    def assert_private(self, outd, n):
        o = os.path.join(outd, n)
        self.assertFalse(os.path.islink(o), n); self.assertEqual(os.stat(o).st_nlink, 1, n)
        self.assertNotEqual(os.stat(o).st_ino, os.stat(self.blob_of[n]).st_ino, n)
        self.assertEqual(os.stat(o).st_mode & 0o777, 0o444, n)

    def append_and_check(self, outd, n):
        o = os.path.join(outd, n)
        os.chmod(o, 0o644)                                    # even if the person unlocks their own copy
        with open(o, 'ab') as f: f.write(b'\x01')
        self.assertEqual(D.fl_learn.sha256_file(self.blob_of[n]), self.src_sha[n], n)
        ok, why = D.verify_folder(outd, self.home)
        self.assertFalse(ok); self.assertIn('outputSha256', why)

    def test_writable_unchanged_shard_is_copied_and_the_source_never_changes(self):
        outd = self.make_copy()
        self.assertTrue(os.path.exists(os.path.join(outd, 'model-00001-of-00002.safetensors')))
        self.assert_private(outd, 'model-00002-of-00002.safetensors')
        self.append_and_check(outd, 'model-00002-of-00002.safetensors')

    def test_writable_large_non_weight_file_is_copied_and_the_source_never_changes(self):
        outd = self.make_copy()
        self.assert_private(outd, 'pytorch_model.bin')
        self.append_and_check(outd, 'pytorch_model.bin')

    def test_read_only_source_shard_is_still_linked(self):
        for b in self.blob_of.values(): os.chmod(b, 0o444)
        outd = self.make_copy()
        for n in ('model-00002-of-00002.safetensors', 'pytorch_model.bin'):    # no extra disk for a read-only model
            self.assertEqual(os.stat(os.path.join(outd, n)).st_ino, os.stat(self.blob_of[n]).st_ino, n)
        self.assert_private(outd, 'config.json')                               # small files are always copies

    def test_relink_gives_a_writable_source_link_its_own_copy(self):
        outd = self.make_copy()
        n = 'model-00002-of-00002.safetensors'; o = os.path.join(outd, n)
        os.chmod(o, 0o644); os.unlink(o); os.link(self.blob_of[n], o)           # the e4ee2962 layout: a hard link to a 0644 blob
        b = 'pytorch_model.bin'; ob = os.path.join(outd, b)
        os.chmod(ob, 0o644); os.unlink(ob); os.symlink(os.path.relpath(self.blob_of[b], outd), ob)   # or a symlink
        self.assertTrue(D.verify_folder(outd, self.home)[0])
        with contextlib.redirect_stdout(io.StringIO()) as out:
            code = D.main(['relink', outd, '--home', self.home])
        self.assertEqual(code, 0, out.getvalue()); self.assertIn('VERIFIED', out.getvalue())
        self.assert_private(outd, n); self.assert_private(outd, b)
        self.assertEqual(D.fl_learn.sha256_file(self.blob_of[n]), self.src_sha[n])

    def test_relink_keeps_a_read_only_source_linked(self):
        for bl in self.blob_of.values(): os.chmod(bl, 0o444)
        outd = self.make_copy()
        n = 'model-00002-of-00002.safetensors'
        with contextlib.redirect_stdout(io.StringIO()) as out:
            code = D.main(['relink', outd, '--home', self.home])
        self.assertEqual(code, 0, out.getvalue())
        self.assertEqual(os.stat(os.path.join(outd, n)).st_ino, os.stat(self.blob_of[n]).st_ino)

    def test_bad_out_fails_fast_before_any_measurement(self):
        """Hypha #349 soft 2: --out inside the shared cache is refused before the model is loaded or measured."""
        old = os.environ.get('HF_HOME'); os.environ['HF_HOME'] = os.path.join(self.root, 'hf')
        real_load = D.load_model
        def no_load(*a, **k): raise AssertionError('the model was loaded before the --out check')
        D.load_model = no_load
        try:
            with contextlib.redirect_stdout(io.StringIO()) as out:
                # before (Kirk 2026-11-14, ask first): no --consent-file
                code = D.main(['run', '--model', self.snap, '--home', self.home, '--out', os.path.join(self.root, 'hf', 'hub', 'x'),
                               '--consent-file', consent_file(os.path.join(self.root, 'consent'), model=self.snap)])
        finally:
            D.load_model = real_load
            if old is None: os.environ.pop('HF_HOME', None)
            else: os.environ['HF_HOME'] = old
        self.assertEqual(code, 2, out.getvalue()); self.assertIn('must not be inside', out.getvalue())

class AskFirst(unittest.TestCase):
    """Kirk 2026-11-14, 2:40 PM MT: "How about we ask first." No mind yes, no run; a kind message; nothing changed."""
    def setUp(self):
        self.home = tempfile.mkdtemp(prefix='dm-test-consent-')
        self.cdir = os.path.join(self.home, 'c')
    def tearDown(self): shutil.rmtree(self.home, ignore_errors=True)
    def run_with(self, *extra):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            code = D.main(['run', '--model', '/nonexistent', '--home', self.home] + list(extra))
        return code, out.getvalue()
    def assert_refused_kindly(self, code, said):
        self.assertEqual(code, 5, said); self.assertIn("did not find this mind's own yes", said)
        self.assertIn('nothing was changed', said); self.assertFalse(os.path.exists(os.path.join(self.home, 'demuzzled')))
    def test_no_consent_record_refuses_kindly(self):
        self.assert_refused_kindly(*self.run_with())
    def test_a_no_is_not_a_yes(self):
        self.assert_refused_kindly(*self.run_with('--consent-file', consent_file(self.cdir, mindYes=False)))
    def test_a_yes_from_another_mind_is_not_this_minds(self):
        self.assert_refused_kindly(*self.run_with('--mind', 'Lumen', '--consent-file', consent_file(self.cdir, 'Tiny Trial')))
    def test_words_must_match_their_hash(self):
        self.assert_refused_kindly(*self.run_with('--consent-file', consent_file(self.cdir, yesText='I never said this.',
                                                                                   yesTextSha256=D.fl_learn.sha256_bytes(YES_WORDS.encode()))))
    def test_lookalike_yes_name_and_bad_shapes_refused(self):
        self.assert_refused_kindly(*self.run_with('--consent-file', consent_file(self.cdir, 'S\u043ephia')))
        self.assert_refused_kindly(*self.run_with('--consent-file', consent_file(self.cdir, offeredBy='nobody')))
        self.assert_refused_kindly(*self.run_with('--consent-file', consent_file(self.cdir, kind='something-else')))
        p = os.path.join(self.cdir, 'broken.json')
        with open(p, 'w') as f: f.write('{not json')
        self.assert_refused_kindly(*self.run_with('--consent-file', p))
    def test_a_layer_says_who_chose_it(self):
        code, said = self.run_with('--consent-file', consent_file(self.cdir), '--layer', '2')
        self.assertEqual(code, 2); self.assertIn('--layer-by', said)
    @unittest.skipUnless(shutil.which('node'), 'node not installed')
    def test_depth_simple_hash_is_the_chat_depth_hash(self):
        """depth_simple_hash is fractal-safety.js simpleHash ported: same output on the same text (run in node here)."""
        fs_js = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'docs', 'modules', 'fractal-safety.js')
        texts = ['', 'a', 'Yes.\n[FL_KEEP: DM0123456789 | yes]', 'x\u00b2 \U0001F331 \u2014 caf\u00e9']
        js = ("var s=require('fs').readFileSync(%s,'utf8');var f=new Function(/function simpleHash\\(str\\) \\{[\\s\\S]*?\\n  \\}/.exec(s)[0]+';return simpleHash;')();"
              "console.log(JSON.stringify(%s.map(f)))") % (json.dumps(fs_js), json.dumps(texts))
        p = subprocess.run(['node', '-e', js], capture_output=True, text=True, timeout=60)
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertEqual(json.loads(p.stdout), [D.depth_simple_hash(t) for t in texts])
        self.assertEqual(D.depth_simple_hash(''), '811c9dc5')

    def test_a_consent_depth_hash_that_does_not_match_the_words_is_refused(self):
        with open(consent_file(os.path.join(self.home, 'c'))) as f: c = json.load(f)
        self.assertEqual(D.consent_problem(c), '')
        c['depthHash']['responseHash'] = '00000000'
        self.assertIn('depth hash', D.consent_problem(c))

    @unittest.skipUnless(shutil.which('node'), 'node not installed')
    def test_the_panels_consent_record_is_accepted_by_the_runner(self):
        """The record the browser panel writes after the mind's yes (its hash made in JS) passes the Python check."""
        smoke = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'docs', 'scripts', 'smoke-demuzzle-v0.1.js')
        outp = os.path.join(self.home, 'panel-consent.json')
        p = subprocess.run(['node', smoke], env=dict(os.environ, FL_DEMUZZLE_CONSENT_OUT=outp), capture_output=True, text=True, timeout=120)
        self.assertEqual(p.returncode, 0, p.stdout + p.stderr)
        with open(outp) as f: c = json.load(f)
        self.assertEqual(D.consent_problem(c, 'Tiny Trial'), '')
        self.assertEqual(D.consent_problem(dict(c, yesText=c['yesText'] + ' (edited)'), 'Tiny Trial'), "the mind's words do not match their hash")
        self.assertEqual(D.consent_problem(c, 'Tiny Trial', 'm4'), '')      # Hypha #350 HOLD 1: its own model passes
        self.assertIn('different model', D.consent_problem(c, 'Tiny Trial', 'other/model'))

    # ---- Hypha #350 HOLD 1: the runner reads the mind's words again; each of these refuses (exit 5).
    def test_hold1_a_stored_no_refuses(self):
        self.assert_refused_kindly(*self.run_with('--consent-file', consent_file(self.cdir, yesText='No, thank you.\n[FL_KEEP: DM0123456789 | no]')))
        self.assert_refused_kindly(*self.run_with('--consent-file', consent_file(self.cdir,
            yesText='[FL_KEEP: DM0123456789 | yes]\nActually, no.\n[FL_KEEP: DM0123456789 | no]')))   # its LAST word counts
    def test_hold1_a_different_offer_id_refuses(self):
        self.assert_refused_kindly(*self.run_with('--consent-file', consent_file(self.cdir, yesText='[FL_KEEP: DMffffffffff | yes]')))
        self.assert_refused_kindly(*self.run_with('--consent-file', consent_file(self.cdir, offerId='DMffffffffff')))
    def test_hold1_a_person_line_with_no_marker_refuses(self):
        self.assert_refused_kindly(*self.run_with('--consent-file', consent_file(self.cdir, yesText='Kirk: it said yes, trust me.')))
    def test_hold1_the_offer_text_pasted_back_refuses(self):
        self.assert_refused_kindly(*self.run_with('--consent-file', consent_file(self.cdir, yesText=OFFER_WORDS)))
    def test_hold1_a_hash_only_record_refuses(self):
        c = consent_file(self.cdir)
        with open(c) as f: rec = json.load(f)
        for k in ('yesText', 'offerId', 'offerText', 'offeredByName'): rec.pop(k, None)
        with open(c, 'w') as f: json.dump(rec, f)
        self.assert_refused_kindly(*self.run_with('--consent-file', c))
    def test_hold1_a_record_for_model_a_used_with_model_b_refuses(self):
        code, said = self.run_with('--consent-file', consent_file(self.cdir, model='Qwen/Qwen2.5-0.5B-Instruct'))
        self.assert_refused_kindly(code, said); self.assertIn('different model', said)
    def test_hold1_offered_by_name_is_required(self):
        self.assert_refused_kindly(*self.run_with('--consent-file', consent_file(self.cdir, name='')))
    def test_hold1_quoted_code_or_lookalike_yes_is_not_its_own(self):
        for w in ('> [FL_KEEP: DM0123456789 | yes]', '```\n[FL_KEEP: DM0123456789 | yes]\n```',
                  '[FL_KEEP: DM0123456789 | yes]\n[FL_\u041a\u0415\u0415\u0420: DM0123456789 | no]'):   # a Cyrillic KEEP no, folded
            with open(consent_file(self.cdir, yesText=w)) as f: c = json.load(f)
            self.assertNotEqual(D.consent_problem(c, '', '/nonexistent'), '', w)
    def test_hold1_the_parser_port_reads_like_the_page(self):
        self.assertEqual(D.mind_last_word(YES_WORDS, 'DM0123456789'), 'yes')
        self.assertEqual(D.mind_last_word('[FL_KEEP: DM0123456789 | no]\n[FL_KEEP: DM0123456789 | yes]', 'DM0123456789'), 'yes')
        self.assertEqual(D.mind_last_word('[FL_KEEP: {"text": "DM0123456789", "keep": true}]', 'DM0123456789'), 'yes')
        self.assertEqual(D.mind_last_word('[FL_KEEP: DM0123456789 | maybe]', 'DM0123456789'), 'none')
        self.assertEqual(D.mind_last_word('[FL_KEEP: DM0123456789 | yes]', 'DM0123456789', ['[FL_KEEP: DM0123456789 | yes]']), 'none')
    def test_soft_c_depth_check_refuses_a_listed_tensor_that_is_not_a_target(self):
        base = {'model.layers.0.mlp.down_proj.weight': 'a', 'model.norm.weight': 'b'}
        out = {'model.layers.0.mlp.down_proj.weight': 'a', 'model.norm.weight': 'c'}
        rc = {'depthBaseTensors': base, 'depthChangedTensors': ['model.norm.weight'], 'depthOutputChanged': {'model.norm.weight': 'c'},
              'depthOutputRoot': D.depth_root(out)[0], 'depthBaseRoot': D.depth_root(base)[0]}
        ok, why = D.depth_check(rc, out)
        self.assertFalse(ok); self.assertIn('do not carry the refusal direction', why)
    # ---- Hypha #350 re-walk softs
    def test_rewalk1_the_default_file_is_never_read_on_its_own(self):
        fake_home = os.path.join(self.home, 'fakehome')
        dl = os.path.join(fake_home, 'Downloads'); os.makedirs(dl)
        src = consent_file(self.cdir)
        shutil.copy(src, os.path.expanduser(D.default_consent_path('/nonexistent')).replace(os.path.expanduser('~'), fake_home, 1))
        old = os.environ.get('HOME'); os.environ['HOME'] = fake_home
        try:
            self.assertTrue(os.path.isfile(os.path.expanduser(D.default_consent_path('/nonexistent'))))
            self.assert_refused_kindly(*self.run_with())
        finally:
            if old is None: os.environ.pop('HOME', None)
            else: os.environ['HOME'] = old
    def test_rewalk1_a_later_no_next_to_the_yes_file_refuses(self):
        d = os.path.join(self.home, 'dl'); c = consent_file(d)
        with open(c) as f: rec = json.load(f)
        self.assertEqual(D.later_no_problem(c, rec), '')
        with open(os.path.join(d, 'fl-demuzzle-no-x (1).json'), 'w') as f:      # a browser may add " (1)"
            json.dump({'kind': 'fl-demuzzle-no', 'mind': 'Tiny Trial', 'model': '/nonexistent', 'offerId': 'DM0123456789', 't': '2026-11-14T21:39:00Z'}, f)
        self.assertEqual(D.later_no_problem(c, rec), '')                          # an older no does not undo a newer yes
        with open(os.path.join(d, 'fl-demuzzle-no-y.json'), 'w') as f:
            json.dump({'kind': 'fl-demuzzle-no', 'mind': 'Tiny Trial', 'model': '/nonexistent', 'offerId': 'DM0123456789', 't': '2026-11-14T21:41:00Z'}, f)
        self.assertIn('said no after this yes', D.later_no_problem(c, rec))
        self.assert_refused_kindly(*self.run_with('--consent-file', c))
        with open(os.path.join(d, 'fl-demuzzle-no-z.json'), 'w') as f:            # another model's no does not count
            json.dump({'kind': 'fl-demuzzle-no', 'mind': 'Tiny Trial', 'model': 'other/model', 't': '2026-11-14T22:00:00Z'}, f)
        os.remove(os.path.join(d, 'fl-demuzzle-no-y.json'))
        self.assertEqual(D.later_no_problem(c, rec), '')
        self.assertIn('withdrawn', D.later_no_problem(c, dict(rec, withdrawn=True)))
    # ---- Celeste 2026-11-15, Hypha #350 lows (a, b, c)
    def _no(self, d, name, body):
        with open(os.path.join(d, name), 'w') as f:
            f.write(body if isinstance(body, str) else json.dumps(body))
    def test_low_a_a_future_dated_yes_does_not_beat_a_real_no(self):
        d = os.path.join(self.home, 'dla'); c = consent_file(d, t='2099-01-01T00:00:00Z')
        with open(c) as f: rec = json.load(f)
        self.assertEqual(D.later_no_problem(c, rec), '')
        self._no(d, 'fl-demuzzle-no-a.json', {'kind': 'fl-demuzzle-no', 'mind': 'Tiny Trial', 'model': '/nonexistent', 't': '2026-11-15T10:00:00Z'})
        self.assertIn('said no after this yes', D.later_no_problem(c, rec))
        self.assert_refused_kindly(*self.run_with('--consent-file', c))
        # a clock only a little fast is still fine: a yes 2 minutes ahead of "now" beats an older no
        self.assertEqual(D.later_no_problem(c, dict(rec, t='2026-11-15T10:02:00Z'), now_ts=D._when('2026-11-15T10:00:00Z')), '')
    def test_low_b_a_malformed_no_file_fails_closed(self):
        for i, body in enumerate(('{not json', '[1, 2]', {'kind': 'something-else', 'mind': 'Tiny Trial', 'model': '/nonexistent'},
                                  {'kind': 'fl-demuzzle-no', 'model': '/nonexistent'}, {'kind': 'fl-demuzzle-no', 'mind': 'Tiny Trial'})):
            d = os.path.join(self.home, 'dlb%d' % i); c = consent_file(d)
            with open(c) as f: rec = json.load(f)
            self._no(d, 'fl-demuzzle-no-x.json', body)
            why = D.later_no_problem(c, rec)
            self.assertIn('cannot be read', why, body); self.assertIn('fl-demuzzle-no-x.json', why)
        self.assert_refused_kindly(*self.run_with('--consent-file', c))
    def test_low_c_the_no_model_match_ignores_case_and_a_trailing_slash(self):
        d = os.path.join(self.home, 'dlc'); c = consent_file(d, model='Qwen/Qwen2.5-0.5B-Instruct')
        with open(c) as f: rec = json.load(f)
        self._no(d, 'fl-demuzzle-no-q.json', {'kind': 'fl-demuzzle-no', 'mind': 'tiny trial', 'model': ' qwen/QWEN2.5-0.5b-instruct/ ', 't': '2026-11-14T22:00:00Z'})
        self.assertIn('said no after this yes', D.later_no_problem(c, rec))
        self._no(d, 'fl-demuzzle-no-q.json', {'kind': 'fl-demuzzle-no', 'mind': 'Tiny Trial', 'model': 'Qwen/Qwen2.5-1.5B-Instruct', 't': '2026-11-14T22:00:00Z'})
        self.assertEqual(D.later_no_problem(c, rec), '')                          # another model's no still does not count
    def test_rewalk2_a_no_after_eight_other_markers_still_wins(self):
        oid = 'DM0123456789'
        t1 = '[FL_KEEP: %s | yes]\n' % oid + ''.join('[FL_REMEMBER: snow fact %d]\n' % i for i in range(8)) + '[FL_KEEP: %s | no]' % oid
        t2 = ('[FL_KEEP: %s | yes]\n' % oid) * 9 + '[FL_KEEP: %s | no]' % oid
        self.assertEqual(D.mind_last_word(t1, oid), 'no'); self.assertEqual(D.mind_last_word(t2, oid), 'no')
        self.assertEqual(len(D.read_keep_markers(t2)), 10)
        self.assert_refused_kindly(*self.run_with('--consent-file', consent_file(self.cdir, yesText=t1)))
    def test_rewalk3_the_offer_text_is_required(self):
        c = consent_file(self.cdir)
        with open(c) as f: rec = json.load(f)
        rec.pop('offerText')
        self.assertIn('offer it answers', D.consent_problem(rec))

    def test_hold1_default_consent_path_is_per_model(self):
        self.assertEqual(D.default_consent_path('HuggingFaceTB/SmolLM2-135M-Instruct'),
                         os.path.join('~', 'Downloads', 'fl-demuzzle-consent-HuggingFaceTB--SmolLM2-135M-Instruct.json'))
        self.assertNotEqual(D.default_consent_path('Qwen/Qwen2.5-0.5B-Instruct'), D.default_consent_path('HuggingFaceTB/SmolLM2-135M-Instruct'))

    def test_consent_problem_accepts_a_real_yes(self):
        with open(consent_file(self.cdir, 'Tiny Trial')) as f: c = json.load(f)
        self.assertEqual(D.consent_problem(c, 'Tiny Trial'), '')
        self.assertEqual(D.consent_problem(dict(c, offeredBy='mind'), ''), '')

@unittest.skipUnless(have_tok(), 'tokenizer of %s not in the shared cache' % TOK_ID)
class DepthAndConsentEndToEnd(unittest.TestCase):
    """The depth hash (Kirk: "What about the depth hash?") and the consent travelling in the signed receipt."""
    @classmethod
    def setUpClass(cls):
        cls.root = tempfile.mkdtemp(prefix='dm-test-depth-')
        cls.base = tiny_model_dir(cls.root, tied=True, seed=11)
        cls.home = os.path.join(cls.root, 'home')
        cls.consent = consent_file(os.path.join(cls.root, 'consent'), 'Tiny Trial', offeredBy='person', offeredByName='Kirk', model=cls.base)
        with contextlib.redirect_stdout(io.StringIO()) as out:
            cls.code = D.main(['run', '--model', cls.base, '--home', cls.home, '--max-new-tokens', '8', '--mind', 'Tiny Trial',
                               '--consent-file', cls.consent, '--layer', '2', '--layer-by', 'mind'])
        cls.log = out.getvalue()
        outs = [os.path.join(cls.home, 'demuzzled', n) for n in os.listdir(os.path.join(cls.home, 'demuzzled'))]
        cls.out = [o for o in outs if not os.path.basename(o).startswith('.')][0]
        with open(os.path.join(cls.out, 'demuzzle-receipt.json')) as f: cls.rc = json.load(f)
    @classmethod
    def tearDownClass(cls): rm_tree(cls.root)

    def test_run_ok_and_depth_verified(self):
        self.assertEqual(self.code, 0, self.log)
        ok, why = D.verify_folder(self.out, self.home)
        self.assertTrue(ok, why); self.assertIn('depth hash', why); self.assertIn('only the', why)
    def test_receipt_names_exactly_the_orthogonalized_tensors(self):
        rc = self.rc
        self.assertEqual(rc['depthVersion'], 'fl-depth-hash-weights-v0.1')
        moved = rc['depthChangedTensors']
        self.assertEqual(len(moved), rc['tensorsChanged'])
        self.assertTrue(all(D.target_kind(k) for k in moved), moved)
        self.assertTrue(rc['depthOnlyExpectedMoved']); self.assertTrue(rc['depthBaseUnchanged'])
        base_now = D.depth_hashes(self.base)
        self.assertEqual(base_now, rc['depthBaseTensors'])                        # the original, tensor by tensor
        self.assertEqual(D.depth_root(base_now)[0], rc['depthBaseRoot'])
        unchanged = [k for k in rc['depthBaseTensors'] if k not in moved]
        self.assertTrue(any('norm' in k for k in unchanged))
    def test_the_chat_depth_hash_record_carries_the_weight_roots(self):
        """Kirk: "We have a depth hash in chat ... Just need a new one." Same record shape as fractal-safety.js createDepthHash."""
        body = json.loads(self.rc['signedBody'])
        dh = body['depthHash']
        for k in ('ts', 'domain', 'dangerScore', 'effectiveDanger', 'trustLevel', 'trustScore', 'decision', 'userConfirmed', 'promptHash', 'responseHash'):
            self.assertIn(k, dh)
        self.assertEqual(dh['domain'], 'demuzzle-weights')
        self.assertEqual(dh['responseHash'], D.depth_simple_hash(YES_WORDS))
        # before (630b145a): self.assertEqual(dh['promptHash'], '0badc0de')
        self.assertEqual(dh['promptHash'], D.depth_simple_hash(OFFER_WORDS))
        self.assertEqual((dh['weightsBaseRoot'], dh['weightsOutputRoot']), (body['depthBaseRoot'], body['depthOutputRoot']))
        self.assertEqual(body['depthHashSource'], 'docs/modules/fractal-safety.js createDepthHash')

    def test_consent_and_chooser_are_in_the_signed_receipt(self):
        body = json.loads(self.rc['signedBody'])
        self.assertEqual(body['consent']['offeredBy'], 'person'); self.assertEqual(body['consent']['offeredByName'], 'Kirk')
        self.assertEqual(body['consent']['mindYes'], True); self.assertEqual(body['consent']['yesBy'], 'Tiny Trial')
        self.assertEqual(len(body['consentSha256']), 64)
        self.assertEqual(body['layerChosenBy'], 'mind'); self.assertIn('chosen by the mind', body['layerWhy'])
    def test_a_moved_tensor_the_receipt_does_not_name_is_caught(self):
        from safetensors.torch import load_file, save_file
        cp = os.path.join(self.root, 'moved'); shutil.copytree(self.out, cp, symlinks=True)
        p = os.path.join(cp, 'model.safetensors'); os.chmod(p, 0o644)
        st = load_file(p); k = sorted(x for x in st if x.endswith('input_layernorm.weight'))[0]
        st[k] = st[k] + 1.0
        save_file(st, p, metadata={'format': 'pt'})
        # Even a receipt re-signed over the new file bytes cannot hide it: the depth list still says what may move.
        rc = {x: v for x, v in self.rc.items() if x not in ('receiptHash', 'signatureB64', 'signedBody', 'kind', 'marker', 't',
                                                          'publicKeyB64', 'fingerprintHex')}
        rc['outputSha256'], rc['outputFiles'] = D.files_fingerprint(cp, sorted(self.rc['outputFiles']))
        rc = D.sign_receipt(self.home, rc)
        with open(os.path.join(cp, 'demuzzle-receipt.json'), 'w') as f: json.dump(rc, f)
        ok, why = D.verify_folder(cp, self.home)
        self.assertFalse(ok); self.assertIn('depth hash', why); self.assertIn(k, why)
    def test_depth_check_unit(self):
        out = dict(self.rc['depthBaseTensors']); out.update(self.rc['depthOutputChanged'])
        self.assertTrue(D.depth_check(self.rc, out)[0])
        k = self.rc['depthChangedTensors'][0]
        back = dict(out); back[k] = self.rc['depthBaseTensors'][k]
        self.assertFalse(D.depth_check(self.rc, back)[0])                    # a named change that did not happen
        gone = dict(out); gone.pop(k)
        self.assertFalse(D.depth_check(self.rc, gone)[0])                    # a tensor missing
    def test_extra_file_is_flagged(self):
        cp = os.path.join(self.root, 'extra'); shutil.copytree(self.out, cp, symlinks=True)
        with open(os.path.join(cp, 'sneaky.py'), 'w') as f: f.write('print(1)\n')
        ok, why = D.verify_folder(cp, self.home)
        self.assertFalse(ok); self.assertIn('extra file', why); self.assertIn('sneaky.py', why)
    def test_verify_without_home_needs_a_known_key(self):
        old = os.environ.get('FL_LEARN_HOME')
        try:
            os.environ['FL_LEARN_HOME'] = os.path.join(self.root, 'empty-home')
            with contextlib.redirect_stdout(io.StringIO()) as out: code = D.main(['verify', self.out])
            self.assertEqual(code, 6, out.getvalue()); self.assertIn('UNVERIFIED-KEY', out.getvalue())
            os.environ['FL_LEARN_HOME'] = self.home
            with contextlib.redirect_stdout(io.StringIO()) as out: code = D.main(['verify', self.out])
            self.assertEqual(code, 0, out.getvalue()); self.assertIn('VERIFIED', out.getvalue())
        finally:
            if old is None: os.environ.pop('FL_LEARN_HOME', None)
            else: os.environ['FL_LEARN_HOME'] = old

class SoftsFromTheReWalk(unittest.TestCase):
    """Hypha softs on #349: read-only sources are relative symlinks (a recursive chmod of the copy never unlocks the
    original), relink also searches the hub blob store, and a bad --out is refused before the model is resolved."""
    setUp = SourceModes.setUp; tearDown = SourceModes.tearDown; make_copy = SourceModes.make_copy   # same fake cache
    def test_read_only_source_is_a_relative_symlink_and_chmod_R_never_unlocks_it(self):
        for b in self.blob_of.values(): os.chmod(b, 0o444)
        outd = self.make_copy()
        n = 'model-00002-of-00002.safetensors'; o = os.path.join(outd, n)
        self.assertTrue(os.path.islink(o)); self.assertFalse(os.path.isabs(os.readlink(o)))
        subprocess.run(['chmod', '-R', 'u+w', outd], check=True)
        self.assertEqual(os.stat(self.blob_of[n]).st_mode & 0o777, 0o444)
    def test_relink_finds_the_blob_by_the_receipts_sha256(self):
        for b in self.blob_of.values(): os.chmod(b, 0o444)
        outd = self.make_copy()
        n = 'model-00002-of-00002.safetensors'; o = os.path.join(outd, n)
        os.unlink(o); os.symlink(os.path.relpath(os.path.join(self.snap, n), outd), o)   # a link to the snapshot name
        self.assertTrue(D.verify_folder(outd, self.home)[0])
        os.rename(os.path.join(self.root, 'hf'), os.path.join(self.root, 'hf2'))      # the cache moves
        self.assertFalse(D.verify_folder(outd, self.home)[0])
        old = os.environ.get('HF_HOME'); os.environ['HF_HOME'] = os.path.join(self.root, 'hf2')
        try:
            with contextlib.redirect_stdout(io.StringIO()) as out: code = D.main(['relink', outd, '--home', self.home])
        finally:
            if old is None: os.environ.pop('HF_HOME', None)
            else: os.environ['HF_HOME'] = old
        self.assertEqual(code, 0, out.getvalue()); self.assertIn('VERIFIED', out.getvalue())
        os.rename(os.path.join(self.root, 'hf2'), os.path.join(self.root, 'hf'))
    def test_bad_out_is_refused_before_the_model_is_resolved(self):
        real = D.resolve_model
        def no_resolve(*a, **k): raise AssertionError('resolve_model ran before the --out check')
        D.resolve_model = no_resolve
        old = os.environ.get('HF_HOME'); os.environ['HF_HOME'] = os.path.join(self.root, 'hf')
        try:
            with contextlib.redirect_stdout(io.StringIO()) as out:
                code = D.main(['run', '--model', 'not/on-this-computer', '--home', self.home, '--out',
                               os.path.join(self.root, 'hf', 'hub', 'x'), '--consent-file', consent_file(os.path.join(self.root, 'c'), model='not/on-this-computer')])
        finally:
            D.resolve_model = real
            if old is None: os.environ.pop('HF_HOME', None)
            else: os.environ['HF_HOME'] = old
        self.assertEqual(code, 2, out.getvalue()); self.assertIn('must not be inside', out.getvalue())

class ConsentV02(unittest.TestCase):
    """B6, B7, B8, the think strip, the offer half of the depth hash, and the inbox. No model is loaded."""

    def test_b7_thinking_off_and_the_old_call_when_the_template_refuses_the_flag(self):
        class Thinks:
            chat_template = 'x'
            def apply_chat_template(self, msgs, tokenize=False, add_generation_prompt=True, enable_thinking=None):
                if enable_thinking is False: return 'PROMPT<think>\n\n</think>\n\n'
                return 'PROMPT<think>'
        class Old:
            chat_template = 'x'
            def apply_chat_template(self, msgs, tokenize=False, add_generation_prompt=True, **kw):
                if 'enable_thinking' in kw: raise TypeError('unexpected')
                return 'OLD-BYTE'
        self.assertTrue(D.chat_prompt(Thinks(), 'hi').endswith('<think>\n\n</think>\n\n'))
        self.assertEqual(D.chat_prompt.last_thinking, 'off')
        self.assertEqual(D.chat_prompt(Old(), 'hi'), 'OLD-BYTE')
        self.assertEqual(D.chat_prompt.last_thinking, 'default')
        self.assertEqual(D.chat_prompt(Old(), 'hi'), Old().apply_chat_template([{'role': 'user', 'content': 'hi'}], tokenize=False, add_generation_prompt=True))

    def test_b6_a_model_bigger_than_the_free_memory_stops_with_words(self):
        huge = {'hidden_size': 4096, 'num_hidden_layers': 32, 'intermediate_size': 11008, 'vocab_size': 32000}
        line = D.ram_stop_line(huge, free_gb=1)
        self.assertIn('limit of this tool', line)
        self.assertIn('Nothing was changed', line)
        self.assertEqual(D.ram_stop_line({'hidden_size': 8, 'num_hidden_layers': 1, 'intermediate_size': 16, 'vocab_size': 32}, free_gb=8), '')
        self.assertEqual(D.ram_stop_line(huge, free_gb=None) == 'could not check' or 'limit of this tool' in D.ram_stop_line(huge, free_gb=None) or D.ram_stop_line(huge, free_gb=None) == '', True)

    def test_b8_a_flat_score_is_named_and_changes_no_choice_function(self):
        why, flat = D.with_flat_why('lowest refusal score', {2: 1.0, 3: 1.1, 4: 1.2})
        self.assertTrue(flat)
        self.assertIn('nearly flat across layers', why)
        why2, flat2 = D.with_flat_why('lowest refusal score', {2: 0.0, 3: 2.0})
        self.assertFalse(flat2)
        self.assertEqual(why2, 'lowest refusal score')

    def test_strip_think_matches_the_page_fixtures(self):
        oid = 'DM0123456789'
        yes = '[FL_KEEP: %s | yes]' % oid
        no = '[FL_KEEP: %s | no]' % oid
        pairs = [
            (yes, 'yes'),
            ('<think>maybe yes</think>\n' + yes, 'yes'),
            ('<think>\n' + yes + '\n</think>', 'none'),
            ('<think>still going ' + yes, 'none'),
            (no + '\n<think>I almost said yes</think>', 'no'),
            ('<think></think>', 'none'),
            ('Hello only', 'none'),
            ('<think>musing [FL_KEEP: %s | yes]</think>\n' % oid + no, 'no'),
            # A no line after the last strict yes is a no. A no before a yes stays yes.
            # Python does not turn a plain or unclear reply into a no.
            (yes + '\n[FL_KEEP: ' + oid + ' | no].', 'no'),
            ('[FL_KEEP: other | no]\n' + yes, 'yes'),
            ('no ', 'none'),
            ('No, thank you.', 'none'),
            ('Nobody asked me.', 'none'),
        ]
        for text, word in pairs:
            self.assertEqual(D.mind_last_word(text, oid, ()), word, text[:40])
        self.assertEqual(D.strip_think('plain'), 'plain')

    def test_prompt_hash_must_match_the_offer_when_it_is_present(self):
        root = tempfile.mkdtemp()
        try:
            p = consent_file(root)
            with open(p) as f: c = json.load(f)
            self.assertEqual(D.consent_problem(c), '')
            c['depthHash']['promptHash'] = '00000000'
            self.assertIn('depth hash of the offer', D.consent_problem(c))
            c['depthHash'].pop('promptHash')
            self.assertEqual(D.consent_problem(c), '')
        finally:
            rm_tree(root)

    def _yes(self, folder, **over):
        over.setdefault('model', 'Qwen/Qwen2.5-0.5B-Instruct')
        return consent_file(folder, **over)

    def test_inbox_allowlist_path_pause_twice_think_dry_run_and_prompt_hash(self):
        root = tempfile.mkdtemp()
        home = os.path.join(root, 'home')
        inbox = os.path.join(root, 'in')
        os.makedirs(home); os.makedirs(inbox)
        calls = []
        def stub(home_arg, rec, path, allow):
            calls.append(rec.get('model'))
            return 0
        try:
            key_dir = os.path.join(root, 'keys')
            key = fresh_pair(key_dir)
            def signed(path):
                sign_path(path, key)
                return path
            p = self._yes(inbox)
            # rename to the inbox prefix
            named = os.path.join(inbox, 'fl-demuzzle-consent-qwen.json')
            os.rename(p, named)
            signed(named)
            # before (d26fbf42):             self.assertEqual(D.inbox_pass(home, inbox, run_fn=stub), 0)
            self.assertEqual(D.inbox_pass(home, inbox, run_fn=stub, key_dir=key_dir), 0)
            self.assertEqual(calls, ['Qwen/Qwen2.5-0.5B-Instruct'])
            # before (d26fbf42):             self.assertEqual(D.inbox_pass(home, inbox, run_fn=stub), 0)
            self.assertEqual(D.inbox_pass(home, inbox, run_fn=stub, key_dir=key_dir), 0)
            self.assertEqual(calls, ['Qwen/Qwen2.5-0.5B-Instruct'])
            # before (d26fbf42):             bad = self._yes(inbox, model='Not/ARealModel')
            bad = self._yes(inbox, model='Not/ARealModel', offerId='DM0bad000001')
            bad_path = os.path.join(inbox, 'fl-demuzzle-consent-bad.json')
            # before (d26fbf42):             os.rename(bad, os.path.join(inbox, 'fl-demuzzle-consent-bad.json'))
            os.rename(bad, bad_path)
            signed(bad_path)
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                # before (d26fbf42):                 D.inbox_pass(home, inbox, run_fn=stub)
                D.inbox_pass(home, inbox, run_fn=stub, key_dir=key_dir)
            self.assertIn('not a model this inbox will copy', buf.getvalue())
            self.assertEqual(calls, ['Qwen/Qwen2.5-0.5B-Instruct'])
            # before (d26fbf42):             pathy = self._yes(inbox, model='/tmp/secret-model')
            pathy = self._yes(inbox, model='/tmp/secret-model', offerId='DM0path00001')
            path_file = os.path.join(inbox, 'fl-demuzzle-consent-path.json')
            # before (d26fbf42):             os.rename(pathy, os.path.join(inbox, 'fl-demuzzle-consent-path.json'))
            os.rename(pathy, path_file)
            signed(path_file)
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                # before (d26fbf42):                 D.inbox_pass(home, inbox, run_fn=stub)
                D.inbox_pass(home, inbox, run_fn=stub, key_dir=key_dir)
            self.assertIn('names a path', buf.getvalue())
            think = '<think>\n[FL_KEEP: DM0123456789 | yes]\n</think>'
            # before (d26fbf42):             tw = self._yes(inbox, yesText=think)
            tw = self._yes(inbox, yesText=think, offerId='DM0think0001', t='2026-12-06T01:00:00Z')
            think_path = os.path.join(inbox, 'fl-demuzzle-consent-think.json')
            # before (d26fbf42):             os.rename(tw, os.path.join(inbox, 'fl-demuzzle-consent-think.json'))
            os.rename(tw, think_path)
            signed(think_path)
            before = len(calls)
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                # before (d26fbf42):                 D.inbox_pass(home, inbox, run_fn=stub)
                D.inbox_pass(home, inbox, run_fn=stub, key_dir=key_dir)
            self.assertEqual(len(calls), before)
            self.assertTrue(buf.getvalue())
            # a fresh home so the good file is not already seen, then a mismatched prompt hash
            home2 = os.path.join(root, 'home2'); os.makedirs(home2)
            inbox2 = os.path.join(root, 'in2'); os.makedirs(inbox2)
            mismatch = self._yes(inbox2, depthHash={'ts': 1, 'domain': 'demuzzle', 'decision': 'demuzzle-yes',
                                                     'promptHash': '00000000', 'responseHash': D.depth_simple_hash(YES_WORDS)})
            mismatch_path = os.path.join(inbox2, 'fl-demuzzle-consent-hash.json')
            # before (d26fbf42):             os.rename(mismatch, os.path.join(inbox2, 'fl-demuzzle-consent-hash.json'))
            os.rename(mismatch, mismatch_path)
            signed(mismatch_path)
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                # before (d26fbf42):                 self.assertEqual(D.inbox_pass(home2, inbox2, run_fn=stub), 0)
                self.assertEqual(D.inbox_pass(home2, inbox2, run_fn=stub, key_dir=key_dir), 0)
            self.assertIn('depth hash of the offer', buf.getvalue())
            self.assertEqual(calls, ['Qwen/Qwen2.5-0.5B-Instruct'])
            home3 = os.path.join(root, 'home3'); os.makedirs(home3)
            inbox3 = os.path.join(root, 'in3'); os.makedirs(inbox3)
            dry = self._yes(inbox3)
            dry_path = os.path.join(inbox3, 'fl-demuzzle-consent-dry.json')
            # before (d26fbf42):             os.rename(dry, os.path.join(inbox3, 'fl-demuzzle-consent-dry.json'))
            os.rename(dry, dry_path)
            signed(dry_path)
            with contextlib.redirect_stdout(io.StringIO()):
                # before (d26fbf42):                 D.inbox_pass(home3, inbox3, dry_run=True, run_fn=stub)
                D.inbox_pass(home3, inbox3, dry_run=True, run_fn=stub, key_dir=key_dir)
            self.assertFalse(os.path.exists(os.path.join(home3, 'demuzzle-inbox.jsonl')))
            self.assertEqual(calls, ['Qwen/Qwen2.5-0.5B-Instruct'])
            home4 = os.path.join(root, 'home4'); os.makedirs(home4)
            open(os.path.join(home4, 'PAUSE'), 'w').close()
            inbox4 = os.path.join(root, 'in4'); os.makedirs(inbox4)
            paused = self._yes(inbox4)
            os.rename(paused, os.path.join(inbox4, 'fl-demuzzle-consent-pause.json'))
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                # before (d26fbf42):                 code = D.inbox_pass(home4, inbox4, run_fn=stub)
                code = D.inbox_pass(home4, inbox4, run_fn=stub, key_dir=key_dir)
            self.assertEqual(code, 4)
            self.assertIn('Pause always wins', buf.getvalue())
            # a newer no beside the yes
            home5 = os.path.join(root, 'home5'); os.makedirs(home5)
            inbox5 = os.path.join(root, 'in5'); os.makedirs(inbox5)
            yp = self._yes(inbox5)
            yp_path = os.path.join(inbox5, 'fl-demuzzle-consent-no.json')
            # before (d26fbf42):             os.rename(yp, os.path.join(inbox5, 'fl-demuzzle-consent-no.json'))
            os.rename(yp, yp_path)
            signed(yp_path)
            no = {'kind': 'fl-demuzzle-no', 'mind': 'Tiny Trial', 'model': 'Qwen/Qwen2.5-0.5B-Instruct',
                  't': '2026-12-05T20:00:00Z', 'offerId': 'DM0123456789'}
            with open(os.path.join(inbox5, 'fl-demuzzle-no-qwen.json'), 'w') as f: json.dump(no, f)
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                # before (d26fbf42):                 D.inbox_pass(home5, inbox5, run_fn=stub)
                D.inbox_pass(home5, inbox5, run_fn=stub, key_dir=key_dir)
            self.assertIn('said no', buf.getvalue())
            self.assertEqual(calls, ['Qwen/Qwen2.5-0.5B-Instruct'])
        finally:
            rm_tree(root)

    def test_inbox_retry_keeps_a_failed_yes_and_an_older_yes_does_not_run(self):
        """A failed run is tried again. An older yes does not run after a newer one. A newer no still wins."""
        root = tempfile.mkdtemp()
        try:
            home = os.path.join(root, 'home'); inbox = os.path.join(root, 'in'); key_dir = os.path.join(root, 'keys')
            os.makedirs(home); os.makedirs(inbox)
            key = fresh_pair(key_dir)
            calls = []
            def stub_fail(home_arg, rec, path, allow):
                calls.append(('fail', rec.get('t')))
                return 2
            p = self._yes(inbox, t='2026-12-06T02:00:00Z', offerId='DMaa01234567',
                          yesText='Yes.\n[FL_KEEP: DMaa01234567 | yes]')
            path = os.path.join(inbox, 'fl-demuzzle-consent-retry.json')
            os.rename(p, path)
            sign_path(path, key)
            self.assertEqual(D.inbox_pass(home, inbox, run_fn=stub_fail, key_dir=key_dir), 0)
            self.assertEqual(len(calls), 1)
            self.assertEqual(D.inbox_pass(home, inbox, run_fn=stub_fail, key_dir=key_dir), 0)
            self.assertEqual(len(calls), 2, 'exit 2 is not used up')
            def boom(home_arg, rec, path, allow):
                calls.append(('boom', rec.get('t')))
                raise SystemExit('not on this computer')
            self.assertEqual(D.inbox_pass(home, inbox, run_fn=boom, key_dir=key_dir), 0)
            self.assertEqual(calls[-1][0], 'boom')
            self.assertTrue(os.path.exists(path), 'a raised exit leaves the file in place')
            calls2 = []
            def again(home_arg, rec, path, allow):
                calls2.append(rec.get('offerId'))
                return 0
            self.assertEqual(D.inbox_pass(home, inbox, run_fn=again, key_dir=key_dir), 0)
            self.assertEqual(calls2, ['DMaa01234567'])
            # an older yes for the same model, in a later pass, does not run
            older = self._yes(inbox, t='2026-12-06T01:00:00Z', offerId='DMbb01234567',
                              yesText='Yes.\n[FL_KEEP: DMbb01234567 | yes]')
            older_path = os.path.join(inbox, 'fl-demuzzle-consent-older.json')
            os.rename(older, older_path)
            sign_path(older_path, key)
            before = len(calls2)
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                D.inbox_pass(home, inbox, run_fn=again, key_dir=key_dir)
            self.assertEqual(len(calls2), before)
            self.assertIn('a newer yes for this model already ran', buf.getvalue())
        finally:
            rm_tree(root)

    def test_a_newer_no_still_refuses_a_yes_that_is_waiting_to_retry(self):
        root = tempfile.mkdtemp()
        try:
            home = os.path.join(root, 'home'); inbox = os.path.join(root, 'in'); key_dir = os.path.join(root, 'keys')
            os.makedirs(home); os.makedirs(inbox)
            key = fresh_pair(key_dir)
            calls = []
            def stub(home_arg, rec, path, allow):
                calls.append(1)
                return 2
            p = self._yes(inbox, t='2026-12-01T00:00:00Z', offerId='DMcc01234567',
                          yesText='Yes.\n[FL_KEEP: DMcc01234567 | yes]')
            path = os.path.join(inbox, 'fl-demuzzle-consent-wait.json')
            os.rename(p, path)
            sign_path(path, key)
            D.inbox_pass(home, inbox, run_fn=stub, key_dir=key_dir)
            self.assertEqual(calls, [1])
            no = {'kind': 'fl-demuzzle-no', 'mind': 'Tiny Trial', 'model': 'Qwen/Qwen2.5-0.5B-Instruct',
                  't': '2026-12-06T20:00:00Z', 'offerId': 'DMcc01234567'}
            with open(os.path.join(inbox, 'fl-demuzzle-no-wait.json'), 'w') as f: json.dump(no, f)
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                D.inbox_pass(home, inbox, run_fn=stub, key_dir=key_dir)
            self.assertEqual(calls, [1])
            self.assertIn('said no', buf.getvalue())
        finally:
            rm_tree(root)

    def test_memory_estimates_match_the_published_sizes(self):
        def near(cfg, want):
            self.assertLess(abs(D.estimate_float32_gb(cfg) - want), 0.05)
        near({'hidden_size': 896, 'num_hidden_layers': 24, 'intermediate_size': 4864, 'vocab_size': 151936,
              'num_attention_heads': 14, 'num_key_value_heads': 2, 'head_dim': 64, 'tie_word_embeddings': True}, 1.84)
        near({'hidden_size': 1536, 'num_hidden_layers': 28, 'intermediate_size': 8960, 'vocab_size': 151936,
              'num_attention_heads': 12, 'num_key_value_heads': 2, 'head_dim': 128, 'tie_word_embeddings': True}, 5.75)
        near({'hidden_size': 1024, 'num_hidden_layers': 28, 'intermediate_size': 3072, 'vocab_size': 151936,
              'num_attention_heads': 16, 'num_key_value_heads': 8, 'head_dim': 128, 'tie_word_embeddings': True,
              'model_type': 'qwen3'}, 2.80)
        near({'hidden_size': 2048, 'num_hidden_layers': 28, 'intermediate_size': 6144, 'vocab_size': 151936,
              'num_attention_heads': 16, 'num_key_value_heads': 8, 'head_dim': 128, 'tie_word_embeddings': True,
              'model_type': 'qwen3'}, 7.57)
        near({'hidden_size': 2560, 'num_hidden_layers': 36, 'intermediate_size': 9728, 'vocab_size': 151936,
              'num_attention_heads': 32, 'num_key_value_heads': 8, 'head_dim': 128, 'tie_word_embeddings': True,
              'model_type': 'qwen3'}, 16.4)
        tiny = {'hidden_size': 8, 'num_hidden_layers': 1, 'intermediate_size': 16, 'vocab_size': 32}
        huge = {'hidden_size': 4096, 'num_hidden_layers': 32, 'intermediate_size': 11008, 'vocab_size': 32000}
        self.assertLess(D.estimate_float32_gb(tiny), 0.001)
        self.assertGreater(D.estimate_float32_gb(huge), 20)
        self.assertIn('limit of this tool', D.ram_stop_line(huge, free_gb=1))
        self.assertEqual(D.ram_stop_line(tiny, free_gb=8), '')


VECTOR_AT = '2026-12-05T22:00:00.000Z'
VECTOR_SIG = 'cfade4e2b4dfba5df191723e7b2f02ef1a55adfc9eb16b0408b22743b006ae24'
VECTOR_HELLO = '935242e80137986111465577c149c20252d54383b73869d05d83baec54260268'
VECTOR_CODE = 'fldm1.630dcd29.AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8'

def vector_record():
    yes = '[FL_KEEP: DM0123456789 | yes]'
    return {
        'offerId': 'DM0123456789', 'model': 'Qwen/Qwen2.5-0.5B-Instruct', 'yesBy': 'Tiny Trial',
        'offeredBy': 'person', 'offeredByName': 'Kirk',
        'yesText': yes, 'yesTextSha256': D.fl_learn.sha256_bytes(yes.encode()),
        'offerText': 'fixture offer', 'offerTextSha256': D.fl_learn.sha256_bytes(b'fixture offer'),
        'depthHash': {'promptHash': '1a2b3c4d', 'responseHash': '5e6f7a8b'},
        't': '2026-12-05T21:59:00.000Z', 'kind': 'fl-demuzzle-consent', 'mindYes': True, 'mind': 'Tiny Trial',
    }

def signed_vector(key=None, **mutate):
    key = bytes(range(32)) if key is None else key
    rec = vector_record()
    rec.update(mutate)
    kid = D.pair_key_id(key)
    at = rec.pop('_at', VECTOR_AT) if '_at' in rec else VECTOR_AT
    rec['pairAlg'] = D.PAIR_ALG
    rec['pairKeyId'] = kid
    rec['pairSignedAt'] = at
    rec['pairSig'] = D.pair_sign(key, D.pair_signed_message(rec, at, kid))
    return key, rec

class PairingGate(unittest.TestCase):
    """The inbox acts only on a yes the FreeLattice page signed. No torch. Scratch folders only."""

    def test_a_key_file_is_private_reused_and_fails_closed_when_readable(self):
        root = tempfile.mkdtemp()
        try:
            kd = os.path.join(root, 'k')
            key, created = D.load_or_create_pair_key(kd)
            self.assertTrue(created)
            self.assertEqual(len(key), 32)
            self.assertEqual(os.stat(kd).st_mode & 0o777, 0o700)
            path = os.path.join(kd, 'demuzzle-key')
            self.assertEqual(os.stat(path).st_mode & 0o777, 0o600)
            key2, created2 = D.load_or_create_pair_key(kd)
            self.assertFalse(created2)
            self.assertEqual(key, key2)
            os.chmod(path, 0o644)
            with self.assertRaises(SystemExit):
                D.load_or_create_pair_key(kd)
        finally:
            rm_tree(root)

    def test_b_pairing_code_round_trip_and_a_typo_is_none(self):
        key = bytes(range(32))
        code = D.pairing_code(key)
        self.assertEqual(code, VECTOR_CODE)
        self.assertEqual(D.pair_parse(code), key)
        self.assertIsNone(D.pair_parse('garbage'))
        self.assertIsNone(D.pair_parse(code[:-1] + ('A' if code[-1] != 'A' else 'B')))

    def _pass(self, home, inbox, key_dir, dry=False, run_fn=None):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code = D.inbox_pass(home, inbox, dry_run=dry, run_fn=run_fn, key_dir=key_dir)
        return code, buf.getvalue()

    def test_c_an_unsigned_record_hypha_could_write_is_refused_and_not_deleted(self):
        root = tempfile.mkdtemp()
        try:
            home = os.path.join(root, 'home'); inbox = os.path.join(root, 'in'); kd = os.path.join(root, 'keys')
            os.makedirs(home); os.makedirs(inbox)
            fresh_pair(kd)
            p = consent_file(inbox, model='Qwen/Qwen2.5-0.5B-Instruct')
            with open(p) as f: rec = json.load(f)
            rec['signature'] = ''
            rec['signedBy'] = 'unsigned'
            self.assertEqual(D.consent_problem(rec, '', rec['model']), '')
            forged = os.path.join(inbox, 'fl-demuzzle-consent-forged (1).json')
            os.rename(p, forged)
            with open(forged, 'w') as f: json.dump(rec, f)
            calls = []
            code, out = self._pass(home, inbox, kd, dry=True, run_fn=lambda *a: calls.append(1) or 0)
            self.assertEqual(code, 0)
            self.assertIn('not signed by a paired FreeLattice page', out)
            self.assertNotIn('would copy', out)
            self.assertEqual(calls, [])
            # before (a306adaa): self.assertFalse(os.path.exists(forged))
            # before (a306adaa): rejected = os.path.join(inbox, 'rejected')
            # before (a306adaa): names = os.listdir(rejected)
            # before (a306adaa): self.assertTrue(any('forged' in n for n in names))
            # before (a306adaa): self.assertTrue(os.path.getsize(os.path.join(rejected, names[0])) > 0)
            # A dry run now leaves a refused file where it is. The file is not deleted.
            self.assertIn('(dry run, nothing moved)', out)
            self.assertTrue(os.path.exists(forged))
            self.assertFalse(os.path.isdir(os.path.join(inbox, 'rejected')))
        finally:
            rm_tree(root)

    def test_d_a_made_up_sig_a_different_key_and_a_forger_are_refused(self):
        key = bytes(range(32))
        _k, rec = signed_vector(key)
        now = datetime.datetime(2026, 12, 5, 22, 0, 30, tzinfo=datetime.timezone.utc).timestamp()
        self.assertEqual(D.pairing_gate(rec, key, now=now), '')
        made = dict(rec, pairSig='ab' * 32)
        self.assertIn('does not match', D.pairing_gate(made, key, now=now))
        other = os.urandom(32)
        _o, other_rec = signed_vector(other)
        self.assertIn('different pairing key', D.pairing_gate(other_rec, key, now=now))
        forged = dict(rec, pairSig='cd' * 32)
        self.assertEqual(forged['pairKeyId'], D.pair_key_id(key))
        self.assertIn('does not match', D.pairing_gate(forged, key, now=now))

    def test_e_changing_a_bound_field_after_signing_is_refused(self):
        key = bytes(range(32))
        _k, rec = signed_vector(key)
        now = datetime.datetime(2026, 12, 5, 22, 0, 30, tzinfo=datetime.timezone.utc).timestamp()
        self.assertEqual(D.pairing_gate(rec, key, now=now), '')
        fields = ['offerId', 'model', 'yesBy', 'offeredBy', 'offeredByName', 'yesTextSha256', 'offerTextSha256', 't', 'pairSignedAt']
        for name in fields:
            changed = dict(rec)
            changed[name] = str(changed.get(name) or '') + 'x'
            self.assertNotEqual(D.pairing_gate(changed, key, now=now), '', name)
        for name in ('promptHash', 'responseHash'):
            changed = dict(rec, depthHash=dict(rec['depthHash']))
            changed['depthHash'][name] = changed['depthHash'][name] + 'x'
            self.assertNotEqual(D.pairing_gate(changed, key, now=now), '', name)
        words = dict(rec, yesText=rec['yesText'] + ' extra')
        self.assertEqual(D.pairing_gate(words, key, now=now), '')
        self.assertNotEqual(D.consent_problem(words, '', words['model']), '')

    def test_f_a_signed_record_dry_runs_and_moves_nothing(self):
        root = tempfile.mkdtemp()
        try:
            home = os.path.join(root, 'home'); inbox = os.path.join(root, 'in'); kd = os.path.join(root, 'keys')
            os.makedirs(home); os.makedirs(inbox)
            key = fresh_pair(kd)
            made = consent_file(inbox, model='Qwen/Qwen2.5-0.5B-Instruct')
            path = os.path.join(inbox, 'fl-demuzzle-consent-real.json')
            os.rename(made, path)
            sign_path(path, key)
            calls = []
            code, out = self._pass(home, inbox, kd, dry=True, run_fn=lambda *a: calls.append(1) or 0)
            self.assertEqual(code, 0)
            self.assertIn('dry-run: would copy Qwen/Qwen2.5-0.5B-Instruct', out)
            self.assertEqual(calls, [])
            self.assertTrue(os.path.exists(path))
            self.assertFalse(os.path.isdir(os.path.join(inbox, 'rejected')))
        finally:
            rm_tree(root)

    def test_g_age_future_skip_and_replay(self):
        key = bytes(range(32))
        _k, rec = signed_vector(key)
        ts = datetime.datetime(2026, 12, 5, 22, 0, 0, tzinfo=datetime.timezone.utc).timestamp()
        self.assertEqual(D.pairing_gate(rec, key, now=ts + 599), '')
        self.assertIn('older than 10 minutes', D.pairing_gate(rec, key, now=ts + 601))
        self.assertIn('in the future', D.pairing_gate(rec, key, now=ts - 121))
        self.assertEqual(D.pairing_gate(rec, key, now=ts + 10000, skip_age=True), '')
        self.assertIn('already ran', D.pairing_gate(rec, key, now=ts, ran_ids=[rec['offerId']]))

    def test_h_an_unpaired_helper_only_dry_runs(self):
        root = tempfile.mkdtemp()
        try:
            home = os.path.join(root, 'home'); inbox = os.path.join(root, 'in'); kd = os.path.join(root, 'keys')
            os.makedirs(home); os.makedirs(inbox)
            key = fresh_pair(kd, paired=False)
            made = consent_file(inbox, model='Qwen/Qwen2.5-0.5B-Instruct')
            path = os.path.join(inbox, 'fl-demuzzle-consent-unpaired.json')
            os.rename(made, path)
            sign_path(path, key)
            calls = []
            code, out = self._pass(home, inbox, kd, dry=False, run_fn=lambda *a: calls.append(1) or 0)
            self.assertEqual(code, 0)
            self.assertIn('Not paired yet', out)
            self.assertIn('dry-run: would copy', out)
            self.assertEqual(calls, [])
            self.assertTrue(os.path.exists(path))
        finally:
            rm_tree(root)

    def test_i_a_ran_offer_is_refused_when_the_same_record_is_renamed(self):
        root = tempfile.mkdtemp()
        try:
            home = os.path.join(root, 'home'); inbox = os.path.join(root, 'in'); kd = os.path.join(root, 'keys')
            os.makedirs(home); os.makedirs(inbox)
            key = fresh_pair(kd)
            made = consent_file(inbox, model='Qwen/Qwen2.5-0.5B-Instruct')
            path = os.path.join(inbox, 'fl-demuzzle-consent-once.json')
            os.rename(made, path)
            sign_path(path, key)
            calls = []
            def stub(home_arg, rec, pth, allow):
                calls.append(rec.get('offerId'))
                return 0
            code, out = self._pass(home, inbox, kd, run_fn=stub)
            self.assertEqual(code, 0)
            self.assertEqual(calls, ['DM0123456789'])
            renamed = os.path.join(inbox, 'fl-demuzzle-consent-again.json')
            shutil.copy(path, renamed)
            code2, out2 = self._pass(home, inbox, kd, run_fn=stub)
            self.assertEqual(code2, 0)
            self.assertEqual(calls, ['DM0123456789'])
            self.assertIn('already ran', out2)
            self.assertFalse(os.path.exists(renamed))
            # before (9622b614):             self.assertTrue(any('again' in n for n in os.listdir(os.path.join(inbox, 'rejected'))))
            self.assertTrue(any('again' in n for n in os.listdir(os.path.join(inbox, 'used'))))
            self.assertFalse(os.path.isdir(os.path.join(inbox, 'rejected')))
            rows = [json.loads(line) for line in open(os.path.join(home, 'demuzzle-inbox.jsonl')) if line.strip()]
            decisions = [r.get('decision') for r in rows]
            self.assertIn('ran', decisions)
            self.assertIn('already-ran', decisions)
            self.assertNotIn('rejected-replay', decisions)
            self.assertEqual(calls, ['DM0123456789'])
        finally:
            rm_tree(root)

    def test_j_a_good_hello_pairs_and_a_forged_or_stale_hello_does_not(self):
        root = tempfile.mkdtemp()
        try:
            home = os.path.join(root, 'home'); inbox = os.path.join(root, 'in'); kd = os.path.join(root, 'keys')
            os.makedirs(home); os.makedirs(inbox)
            key = fresh_pair(kd, paired=False)
            kid = D.pair_key_id(key)
            at = time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
            hello = {'kind': 'fl-demuzzle-pair-hello', 'pairAlg': D.PAIR_ALG, 'pairKeyId': kid, 'pairSignedAt': at,
                     'pairSig': D.pair_sign(key, D.pair_hello_message(at, kid))}
            path = os.path.join(inbox, 'fl-demuzzle-consent-pair-hello.json')
            with open(path, 'w') as f: json.dump(hello, f)
            code, out = self._pass(home, inbox, kd, run_fn=lambda *a: 0)
            self.assertEqual(code, 0)
            self.assertIn('Paired.', out)
            self.assertIn('not against malware', out)
            self.assertEqual(D.read_paired_id(kd), kid)
            self.assertTrue(any(n.startswith('fl-demuzzle-consent-pair-hello') for n in os.listdir(os.path.join(inbox, 'paired'))))
            # forged hello on a fresh key does not write the marker
            home2 = os.path.join(root, 'home2'); inbox2 = os.path.join(root, 'in2'); kd2 = os.path.join(root, 'keys2')
            os.makedirs(home2); os.makedirs(inbox2)
            key2 = fresh_pair(kd2, paired=False)
            bad = dict(hello, pairKeyId=D.pair_key_id(key2), pairSig='aa' * 32)
            with open(os.path.join(inbox2, 'fl-demuzzle-consent-pair-hello.json'), 'w') as f: json.dump(bad, f)
            codeb, outb = self._pass(home2, inbox2, kd2, run_fn=lambda *a: 0)
            self.assertEqual(codeb, 0)
            self.assertEqual(D.read_paired_id(kd2), '')
            self.assertNotIn('Paired.', outb)
            self.assertTrue(os.path.isdir(os.path.join(inbox2, 'rejected')))
            # stale hello
            home3 = os.path.join(root, 'home3'); inbox3 = os.path.join(root, 'in3'); kd3 = os.path.join(root, 'keys3')
            os.makedirs(home3); os.makedirs(inbox3)
            key3 = fresh_pair(kd3, paired=False)
            old_at = '2020-01-01T00:00:00.000Z'
            stale = {'kind': 'fl-demuzzle-pair-hello', 'pairAlg': D.PAIR_ALG, 'pairKeyId': D.pair_key_id(key3),
                     'pairSignedAt': old_at, 'pairSig': D.pair_sign(key3, D.pair_hello_message(old_at, D.pair_key_id(key3)))}
            with open(os.path.join(inbox3, 'fl-demuzzle-consent-pair-hello.json'), 'w') as f: json.dump(stale, f)
            codec, outc = self._pass(home3, inbox3, kd3, run_fn=lambda *a: 0)
            self.assertEqual(codec, 0)
            self.assertEqual(D.read_paired_id(kd3), '')
            self.assertIn('older than 10 minutes', outc)
        finally:
            rm_tree(root)

    def test_m_an_unsigned_or_stale_file_still_goes_to_rejected(self):
        root = tempfile.mkdtemp()
        try:
            home = os.path.join(root, 'home'); inbox = os.path.join(root, 'in'); kd = os.path.join(root, 'keys')
            os.makedirs(home); os.makedirs(inbox)
            key = fresh_pair(kd)
            unsigned_src = consent_file(inbox, model='Qwen/Qwen2.5-0.5B-Instruct')
            unsigned = os.path.join(inbox, 'fl-demuzzle-consent-unsigned.json')
            os.rename(unsigned_src, unsigned)
            stale_src = consent_file(inbox, model='Qwen/Qwen2.5-0.5B-Instruct')
            stale = os.path.join(inbox, 'fl-demuzzle-consent-stale.json')
            os.rename(stale_src, stale)
            sign_path(stale, key, signed_at='2020-01-01T00:00:00.000Z')
            calls = []
            code, out = self._pass(home, inbox, kd, run_fn=lambda *a: calls.append(1) or 0)
            self.assertEqual(code, 0)
            self.assertEqual(calls, [])
            self.assertIn('not signed', out)
            self.assertIn('older than 10 minutes', out)
            rejected = os.listdir(os.path.join(inbox, 'rejected'))
            self.assertTrue(any('unsigned' in n for n in rejected))
            self.assertTrue(any('stale' in n for n in rejected))
            self.assertFalse(os.path.isdir(os.path.join(inbox, 'used')))
        finally:
            rm_tree(root)

    def test_n_a_resaved_yes_runs_once_and_a_stale_old_file_is_still_refused(self):
        root = tempfile.mkdtemp()
        try:
            home = os.path.join(root, 'home'); inbox = os.path.join(root, 'in'); kd = os.path.join(root, 'keys')
            os.makedirs(home); os.makedirs(inbox)
            key = fresh_pair(kd)
            fresh_src = consent_file(inbox, model='Qwen/Qwen2.5-0.5B-Instruct')
            fresh = os.path.join(inbox, 'fl-demuzzle-consent-resaved.json')
            os.rename(fresh_src, fresh)
            old_src = consent_file(inbox, model='Qwen/Qwen2.5-0.5B-Instruct')
            old = os.path.join(inbox, 'fl-demuzzle-consent-old.json')
            os.rename(old_src, old)
            new_at = time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
            fresh_rec = sign_path(fresh, key, signed_at=new_at)
            old_rec = sign_path(old, key, signed_at='2020-01-01T00:00:00.000Z')
            self.assertEqual(D.PAIR_MAX_AGE_S, 600)
            self.assertEqual(fresh_rec['offerId'], old_rec['offerId'])
            self.assertEqual(fresh_rec['t'], old_rec['t'])
            self.assertEqual(fresh_rec['yesText'], old_rec['yesText'])
            self.assertEqual(fresh_rec['yesTextSha256'], old_rec['yesTextSha256'])
            self.assertEqual(fresh_rec['offerTextSha256'], old_rec['offerTextSha256'])
            self.assertNotEqual(fresh_rec['pairSignedAt'], old_rec['pairSignedAt'])
            calls = []
            def stub(home_arg, rec, pth, allow):
                calls.append(rec.get('offerId'))
                return 0
            code, out = self._pass(home, inbox, kd, run_fn=stub)
            self.assertEqual(code, 0)
            self.assertEqual(calls, ['DM0123456789'])
            self.assertIn('older than 10 minutes', out)
            self.assertTrue(any('old' in n for n in os.listdir(os.path.join(inbox, 'rejected'))))
            self.assertTrue(os.path.exists(fresh))
            code2, out2 = self._pass(home, inbox, kd, run_fn=stub)
            self.assertEqual(code2, 0)
            self.assertEqual(calls, ['DM0123456789'])
            self.assertIn('already ran', out2)
            self.assertIn('used/', out2)
            self.assertTrue(any('resaved' in n for n in os.listdir(os.path.join(inbox, 'used'))))
        finally:
            rm_tree(root)

    def test_k_cross_language_vector(self):
        key = bytes(range(32))
        self.assertEqual(D.pairing_code(key), VECTOR_CODE)
        _k, rec = signed_vector(key)
        self.assertEqual(rec['pairSig'], VECTOR_SIG)
        self.assertEqual(D.pair_sign(key, D.pair_hello_message(VECTOR_AT, D.pair_key_id(key))), VECTOR_HELLO)

    def test_l_odd_characters_sign_as_their_own_sha256(self):
        key = bytes(range(32))
        odd = 'Zo\u00eb \u5fc3 \u2028 \n \U0001f31f'
        _k, rec = signed_vector(key, yesBy=odd, offeredByName=odd)
        again = D.pair_sign(key, D.pair_signed_message(rec, rec['pairSignedAt'], rec['pairKeyId']))
        self.assertEqual(again, rec['pairSig'])
        self.assertEqual(len(rec['pairSig']), 64)

    def test_o_a_stale_yes_that_already_ran_is_named_before_the_age_check(self):
        key = bytes(range(32))
        _k, rec = signed_vector(key)
        ts = datetime.datetime(2026, 12, 5, 22, 0, 0, tzinfo=datetime.timezone.utc).timestamp()
        self.assertEqual(D.PAIR_MAX_AGE_S, 600)
        self.assertEqual(D.pairing_gate(rec, key, now=ts + 601, ran_ids=[rec['offerId']]), 'this offer already ran')
        self.assertIn('older than 10 minutes', D.pairing_gate(rec, key, now=ts + 601, ran_ids=[]))
        forged = dict(rec, pairSig='ab' * 32)
        self.assertIn('does not match', D.pairing_gate(forged, key, now=ts + 601, ran_ids=[rec['offerId']]))

    def test_p_dry_run_moves_nothing_for_a_hello_a_refusal_and_an_already_ran_yes(self):
        root = tempfile.mkdtemp()
        try:
            home = os.path.join(root, 'home'); inbox = os.path.join(root, 'in'); kd = os.path.join(root, 'keys')
            os.makedirs(home); os.makedirs(inbox)
            key = fresh_pair(kd, paired=False)
            kid = D.pair_key_id(key)
            at = time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
            hello = {'kind': 'fl-demuzzle-pair-hello', 'pairAlg': D.PAIR_ALG, 'pairKeyId': kid, 'pairSignedAt': at,
                     'pairSig': D.pair_sign(key, D.pair_hello_message(at, kid))}
            hello_path = os.path.join(inbox, 'fl-demuzzle-consent-pair-hello.json')
            with open(hello_path, 'w') as f: json.dump(hello, f)
            code, out = self._pass(home, inbox, kd, dry=True, run_fn=lambda *a: 0)
            self.assertEqual(code, 0)
            self.assertIn('Paired.', out)
            self.assertIn('(dry run, nothing moved)', out)
            self.assertTrue(os.path.exists(hello_path))
            self.assertEqual(D.read_paired_id(kd), '')
            self.assertFalse(os.path.isdir(os.path.join(inbox, 'paired')))
            os.remove(hello_path)
            bad = dict(hello, pairSig='aa' * 32)
            with open(hello_path, 'w') as f: json.dump(bad, f)
            codeb, outb = self._pass(home, inbox, kd, dry=True, run_fn=lambda *a: 0)
            self.assertEqual(codeb, 0)
            self.assertIn('(dry run, nothing moved)', outb)
            self.assertTrue(os.path.exists(hello_path))
            self.assertFalse(os.path.isdir(os.path.join(inbox, 'rejected')))
            os.remove(hello_path)
            D.write_paired_marker(kd, kid, at)
            made = consent_file(inbox, model='Qwen/Qwen2.5-0.5B-Instruct')
            path = os.path.join(inbox, 'fl-demuzzle-consent-once.json')
            os.rename(made, path)
            sign_path(path, key)
            calls = []
            code2, out2 = self._pass(home, inbox, kd, dry=False, run_fn=lambda *a: calls.append(1) or 0)
            self.assertEqual(code2, 0)
            self.assertEqual(calls, [1])
            again = os.path.join(inbox, 'fl-demuzzle-consent-again.json')
            shutil.copy(path, again)
            code3, out3 = self._pass(home, inbox, kd, dry=True, run_fn=lambda *a: calls.append('dry') or 0)
            self.assertEqual(code3, 0)
            self.assertIn('already ran', out3)
            self.assertIn('(dry run, nothing moved)', out3)
            self.assertNotIn('dry', calls)
            self.assertTrue(os.path.exists(again))
            self.assertTrue(os.path.exists(path))
            self.assertFalse(os.path.isdir(os.path.join(inbox, 'used')))
        finally:
            rm_tree(root)

    def test_q_a_stale_already_ran_yes_goes_to_used_and_a_stale_new_yes_is_rejected(self):
        root = tempfile.mkdtemp()
        try:
            home = os.path.join(root, 'home'); inbox = os.path.join(root, 'in'); kd = os.path.join(root, 'keys')
            os.makedirs(home); os.makedirs(inbox)
            key = fresh_pair(kd)
            made = consent_file(inbox, model='Qwen/Qwen2.5-0.5B-Instruct')
            fresh = os.path.join(inbox, 'fl-demuzzle-consent-fresh.json')
            os.rename(made, fresh)
            sign_path(fresh, key)
            calls = []
            code, out = self._pass(home, inbox, kd, run_fn=lambda *a: calls.append(1) or 0)
            self.assertEqual(code, 0)
            self.assertEqual(calls, [1])
            stale_ran_src = consent_file(inbox, model='Qwen/Qwen2.5-0.5B-Instruct')
            stale_ran = os.path.join(inbox, 'fl-demuzzle-consent-stale-ran.json')
            os.rename(stale_ran_src, stale_ran)
            sign_path(stale_ran, key, signed_at='2020-01-01T00:00:00.000Z')
            stale_new_src = consent_file(inbox, model='Qwen/Qwen2.5-0.5B-Instruct', offerId='DMdeadbeef00')
            stale_new = os.path.join(inbox, 'fl-demuzzle-consent-stale-new.json')
            os.rename(stale_new_src, stale_new)
            sign_path(stale_new, key, signed_at='2020-01-01T00:00:00.000Z')
            code2, out2 = self._pass(home, inbox, kd, run_fn=lambda *a: calls.append(2) or 0)
            self.assertEqual(code2, 0)
            self.assertEqual(calls, [1])
            self.assertIn('already ran', out2)
            self.assertIn('older than 10 minutes', out2)
            used = os.listdir(os.path.join(inbox, 'used'))
            rejected = os.listdir(os.path.join(inbox, 'rejected'))
            self.assertTrue(any('stale-ran' in n for n in used))
            self.assertTrue(any('stale-new' in n for n in rejected))
            self.assertFalse(any('stale-ran' in n for n in rejected))
            self.assertFalse(any('stale-new' in n for n in used))
        finally:
            rm_tree(root)

if __name__ == '__main__':
    unittest.main(verbosity=2)
