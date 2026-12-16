// 설정 '자료' 탭 (설계서 5.10·7.5): 백업 내보내기 · 가져오기(2.0 백업 또는 1.x 설정 파일) · 기본값으로 되돌리기(한 번 더 묻기) · 오프라인 · 버전·라이선스.
// 가져오기는 파일을 먼저 읽어 보고(parseBackup) 한 번 더 물은 뒤에만 적용한다. 틀린 파일이면 아무것도 바꾸지 않는다.
import { useRef, useState } from 'react';
import {
  BACKUP_MAX_BYTES, BACKUP_MESSAGES, applyBackup, backupFileName, buildBackup, confirmMessage, parseBackup, serializeBackup, type ParsedBackup,
} from '../../../storage/backup';
import { APP_VERSION } from '../../../storage/version';
import { useSettings } from '../../../state/settingsStore';
import { offlineLine, useUpdate } from '../../../state/updateStore';
import { Button } from '../../../ui/Button';

type Step = { kind: 'idle' } | { kind: 'import'; backup: ParsedBackup } | { kind: 'reset' };

function download(text: string, name: string): boolean {
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  } catch {
    return false;
  }
}

export function DataTab() {
  const [step, setStep] = useState<Step>({ kind: 'idle' });
  const [message, setMessage] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const offline = useUpdate((s) => s.offline);

  const exportBackup = () => {
    const now = new Date();
    setMessage(download(serializeBackup(buildBackup(now)), backupFileName(now)) ? '백업 파일을 저장했어요.' : BACKUP_MESSAGES.saveFailed);
  };

  const chooseFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > BACKUP_MAX_BYTES) return setMessage(BACKUP_MESSAGES.tooBig);
    const result = parseBackup(await file.text());
    if (!result.ok) return setMessage(result.reason === 'too-big' ? BACKUP_MESSAGES.tooBig : BACKUP_MESSAGES.unsupported);
    setMessage('');
    setStep({ kind: 'import', backup: result.backup });
  };

  const confirmImport = (backup: ParsedBackup) => {
    setMessage(applyBackup(backup) ? '가져왔어요.' : BACKUP_MESSAGES.saveFailed);
    setStep({ kind: 'idle' });
  };

  const confirmReset = () => {
    useSettings.getState().reset();
    setMessage('설정을 기본값으로 되돌렸어요.');
    setStep({ kind: 'idle' });
  };

  return (
    <div className="sd-tab">
      <div className="sd-item sd-buttons">
        <Button label="백업 내보내기" data-testid="backup-export" onClick={exportBackup} />
        <Button label="백업 가져오기" data-testid="backup-import" onClick={() => fileInput.current?.click()} />
        <Button label="기본값으로 되돌리기" data-testid="settings-reset" onClick={() => setStep({ kind: 'reset' })} />
        <input
          ref={fileInput} type="file" accept=".json,application/json" hidden data-testid="backup-file" aria-label="백업 파일 고르기"
          onChange={(e) => { void chooseFile(e.target.files?.[0]); e.target.value = ''; }}
        />
      </div>
      {step.kind === 'import' && (
        <div className="sd-confirm" role="alertdialog" aria-label="백업 가져오기 확인" data-testid="import-confirm">
          <p>{confirmMessage(step.backup)}. 가져올까요?</p>
          <Button label="가져오기" tone="primary" data-testid="import-yes" onClick={() => confirmImport(step.backup)} />
          <Button label="취소" data-testid="import-no" onClick={() => setStep({ kind: 'idle' })} />
        </div>
      )}
      {step.kind === 'reset' && (
        <div className="sd-confirm" role="alertdialog" aria-label="기본값으로 되돌리기 확인" data-testid="reset-confirm">
          <p>설정을 모두 기본값으로 되돌릴까요? 수업 위치와 관찰 기록은 그대로예요.</p>
          <Button label="되돌리기" tone="stop" data-testid="reset-yes" onClick={confirmReset} />
          <Button label="취소" data-testid="reset-no" onClick={() => setStep({ kind: 'idle' })} />
        </div>
      )}
      <p className="sd-message" role="status" data-testid="data-message">{message}</p>
      <div className="sd-item sd-about">
        <p data-testid="offline-status">{`오프라인: ${offlineLine(offline, APP_VERSION)}`}</p>
        <p>{`멜로디카 클래스 ${APP_VERSION}`}</p>
        <p>글꼴·기호: Noto Sans KR 등 SIL Open Font License 1.1</p>
      </div>
    </div>
  );
}
