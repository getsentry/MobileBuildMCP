import { EventEmitter } from 'node:events';
import { rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';

import {
  listActiveVideoCaptureSessionIds,
  startSimulatorVideoCapture,
  stopSimulatorVideoCapture,
} from '../video_capture.ts';
import type { CommandExecutor } from '../execution/index.ts';

const AXE_HELPERS = {
  getAxePath: () => '/fake/axe',
  getBundledAxeEnvironment: () => ({}),
};

const managedPaths: string[] = [];

function createFakeChild(): EventEmitter & Record<string, unknown> {
  const child = new EventEmitter() as EventEmitter & Record<string, unknown>;
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.exitCode = 0;
  child.signalCode = null;
  child.kill = () => {};
  return child;
}

function createExecutor(child: EventEmitter, commands: string[][]): CommandExecutor {
  return (async (command: string[]) => {
    commands.push(command);
    return { success: true, process: child };
  }) as unknown as CommandExecutor;
}

function outputPathFrom(command: string[]): string {
  const index = command.indexOf('--output');
  expect(index).toBeGreaterThanOrEqual(0);
  const path = command[index + 1];
  managedPaths.push(path);
  return path;
}

afterEach(() => {
  for (const path of managedPaths.splice(0)) {
    rmSync(path, { force: true });
  }
});

describe('startSimulatorVideoCapture', () => {
  it('writes the recording to a tool-managed path outside the working directory', async () => {
    const simulatorUuid = '11111111-1111-1111-1111-111111111111';
    const commands: string[][] = [];
    const executor = createExecutor(createFakeChild(), commands);

    const result = await startSimulatorVideoCapture(
      { simulatorUuid, fps: 30 },
      executor,
      AXE_HELPERS,
    );

    expect(result.started).toBe(true);
    const command = commands[0];
    const outputPath = outputPathFrom(command);

    expect(command).toContain('record-video');
    expect(outputPath.startsWith(tmpdir())).toBe(true);
    expect(outputPath.endsWith('.mp4')).toBe(true);
    expect(command).not.toContain('axe-video');

    await stopSimulatorVideoCapture({ simulatorUuid }, executor);
  });
});

describe('stopSimulatorVideoCapture', () => {
  it('returns the managed recording path when the file exists', async () => {
    const simulatorUuid = '22222222-2222-2222-2222-222222222222';
    const commands: string[][] = [];
    const executor = createExecutor(createFakeChild(), commands);

    await startSimulatorVideoCapture({ simulatorUuid }, executor, AXE_HELPERS);
    const outputPath = outputPathFrom(commands[0]);
    writeFileSync(outputPath, 'video');

    const result = await stopSimulatorVideoCapture({ simulatorUuid }, executor);

    expect(result.stopped).toBe(true);
    if (result.stopped) {
      expect(result.parsedPath).toBe(outputPath);
    }
    expect(listActiveVideoCaptureSessionIds()).not.toContain(simulatorUuid);
  });

  it('falls back to the path printed by AXe when the managed file is missing', async () => {
    const simulatorUuid = '33333333-3333-3333-3333-333333333333';
    const commands: string[][] = [];
    const child = createFakeChild();
    const executor = createExecutor(child, commands);

    await startSimulatorVideoCapture({ simulatorUuid }, executor, AXE_HELPERS);
    const axePath = `/tmp/axe-video-${simulatorUuid}.mp4`;
    (child.stdout as EventEmitter).emit('data', `${axePath}\n`);

    const result = await stopSimulatorVideoCapture({ simulatorUuid }, executor);

    expect(result.stopped).toBe(true);
    if (result.stopped) {
      expect(result.parsedPath).toBe(axePath);
    }
  });
});
