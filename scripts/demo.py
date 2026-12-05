"""Run the real CLI on fictional sample data. No Grok Bot app, account or internet access.

The source app and the OpenMaus server are the local protocol twins from tests/.
Usage: python scripts/demo.py [--transcript FILE]
"""
from __future__ import annotations
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

REPO = Path(__file__).resolve().parents[1]
TESTS = REPO / 'tests'
sys.path[:0] = [str(REPO), str(TESTS)]
from grokbot_exporter.cloud_export import export_cloud  # noqa: E402
from twins import OpenMausTwin  # noqa: E402

ENTRY = "import sys; sys.argv[0] = 'grokbot-exporter'; from grokbot_exporter.cli import main; main()"


def source_state() -> dict:
    load = lambda name: json.loads((TESTS / 'fixtures' / name).read_text())
    entries = load('reader-transcript.json')['entries']
    chart = next(entry['message']['url'] for entry in entries if entry['id'] == 'image')
    # A 1x1 PNG that only the source app's image reader returns.
    png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ZkAAAAASUVORK5CYII='
    return dict(roster=load('roster.json'),
                setup=dict(reader=load('reader-setup.json'),
                           writer=dict(skills=dict(ok=True, value=[]), routines=dict(ok=True, value=[]))),
                entries=dict(reader=entries, writer=[]), files={chart: png})


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--transcript', type=Path, help='Also write each command and its output as JSON')
    args = parser.parse_args()
    steps = []
    with tempfile.TemporaryDirectory(prefix='grokbot-demo-') as folder:
        root = Path(folder)
        bin_dir = root / 'bin'
        bin_dir.mkdir()
        shutil.copy(TESTS / 'twin_playwright.js', bin_dir / 'playwright-cli')
        (bin_dir / 'playwright-cli').chmod(0o700)
        state_file = root / 'source.json'
        state = source_state()
        # The cloud side: the same function that cloud_export.py runs in the source cloud terminal.
        workspace = root / 'cloud-source/workspace'
        workspace.mkdir(parents=True)
        (workspace / 'notes.md').write_text('# Project\n\n- Read notes\n- Write update\n')
        state['remoteRoot'] = str(root / 'remote')
        export_cloud(root / 'remote', root / 'cloud-source/agents', workspace, root / 'cloud-source/reference')
        state_file.write_text(json.dumps(state))
        (root / 'config.json').write_text(json.dumps(dict(modelSelection=dict(instanceId='local', model='example'))))
        env = dict(os.environ, GROKBOT_TWIN_STATE=str(state_file), PATH=str(bin_dir) + os.pathsep + os.environ['PATH'],
                   PYTHONPATH=str(REPO))

        def run(*command: str, fails: bool = False, shell: str | None = None) -> None:
            shown = shell or 'grokbot-exporter ' + ' '.join(command)
            print('$ ' + shown, flush=True)
            # Same entry point and program name as the installed grokbot-exporter command.
            argv = ['sh', '-c', shell] if shell else [sys.executable, '-c', ENTRY, *command]
            result = subprocess.run(argv, cwd=root, env=env, capture_output=True, text=True, timeout=120)
            output = (result.stdout + result.stderr).replace(str(root), '<demo>').rstrip()
            print(output + '\n' if output else '', flush=True)
            steps.append(dict(command=shown, output=output, code=result.returncode))
            if bool(result.returncode) != fails:
                raise SystemExit(f'Demo step gave an unexpected result: {shown}')

        session = ['--session', 'digital-twin']
        run('capture', *session, '--output', 'export')
        run('pull-cloud', *session, '--bot-id', 'reader', '--output', 'export')
        run('recover-files', *session, '--source', 'export')
        run('check', '--source', 'export')
        run('openmaus', 'build', '--source', 'export', '--output', 'openmaus.json', '--host-root', '.')
        with OpenMausTwin(root) as target:
            target_args = ['--bundle', 'openmaus.json', '--url', target.url, '--receipt', 'receipt.json']
            run('openmaus', 'apply', '--config', 'config.json', *target_args)
            run('openmaus', 'verify', *target_args, '--complete')
        run(shell='echo >> export/reader-transcript.json')
        run('check', '--source', 'export', fails=True)
    if args.transcript:
        args.transcript.write_text(json.dumps(steps, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
