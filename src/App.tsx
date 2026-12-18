import { useState } from 'react';
import { ActiveTab, Header } from './components/Header';
import { SingleStudio } from './components/SingleStudio';
import { BatchCsv } from './components/BatchCsv';
import { SettingsModal } from './components/SettingsModal';
import {
  deleteGeminiApiKeyCookie,
  getGeminiApiKeyFromCookie,
  saveGeminiApiKeyToCookie,
} from './services/cookies';
import {
  DEFAULT_MIXING_CONFIG,
  DEFAULT_TTS_STYLE,
  MixingConfig,
  VoiceName,
  WavCodec,
} from './types/ivr';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('single');
  const [apiKey, setApiKey] = useState<string>(() => getGeminiApiKeyFromCookie());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const [selectedVoice, setSelectedVoice] = useState<VoiceName>('Kore');
  const [ttsStyle, setTtsStyle] = useState<string>(DEFAULT_TTS_STYLE);
  const [codec, setCodec] = useState<WavCodec>('pcm_s16le');
  const [mixing, setMixing] = useState<MixingConfig>(DEFAULT_MIXING_CONFIG);

  const handleSaveApiKey = (newKey: string) => {
    saveGeminiApiKeyToCookie(newKey);
    setApiKey(newKey.trim());
  };

  const handleDeleteApiKey = () => {
    deleteGeminiApiKeyCookie();
    setApiKey('');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        hasApiKey={Boolean(apiKey)}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {activeTab === 'single' ? (
          <SingleStudio
            apiKey={apiKey}
            onOpenSettings={() => setIsSettingsOpen(true)}
            selectedVoice={selectedVoice}
            onVoiceChange={setSelectedVoice}
            ttsStyle={ttsStyle}
            onTtsStyleChange={setTtsStyle}
            codec={codec}
            onCodecChange={setCodec}
            mixing={mixing}
            onMixingChange={setMixing}
          />
        ) : (
          <BatchCsv
            apiKey={apiKey}
            onOpenSettings={() => setIsSettingsOpen(true)}
            selectedVoice={selectedVoice}
            onVoiceChange={setSelectedVoice}
            ttsStyle={ttsStyle}
            onTtsStyleChange={setTtsStyle}
            codec={codec}
            onCodecChange={setCodec}
            mixing={mixing}
            onMixingChange={setMixing}
          />
        )}
      </main>

      <SettingsModal
        isOpen={isSettingsOpen}
        currentKey={apiKey}
        onClose={() => setIsSettingsOpen(false)}
        onSave={handleSaveApiKey}
        onDelete={handleDeleteApiKey}
      />
    </div>
  );
}
