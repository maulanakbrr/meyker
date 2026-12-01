import { useState } from 'react'
import { Send, CheckCircle, Bot, ExternalLink, Copy, RefreshCw, Unlink } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog'
import { Button } from '../ui/button'

interface TelegramSettingsModalProps {
  isOpen: boolean
  onClose: () => void
  telegramChatId?: string | null
  telegramUsername?: string | null
  userId: string
  onTelegramUpdated: (chatId: string | null, username: string | null) => void
}

export function TelegramSettingsModal({
  isOpen,
  onClose,
  telegramChatId,
  telegramUsername,
  userId,
  onTelegramUpdated,
}: TelegramSettingsModalProps) {
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const botUsername = import.meta.env.VITE_TELEGRAM_BOT_USERNAME || 'MeykerBot'
  const pairingPayload = `bind_${userId}`
  const deepLinkUrl = `https://t.me/${botUsername}?start=${pairingPayload}`

  const handleRefreshStatus = async () => {
    setLoading(true)
    setErrorMsg('')
    setStatusMsg('')
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('telegram_chat_id, telegram_username')
        .eq('id', userId)
        .maybeSingle()

      if (error) throw error

      onTelegramUpdated(data?.telegram_chat_id || null, data?.telegram_username || null)
      if (data?.telegram_chat_id) {
        setStatusMsg('Akun Telegram terhubung dan siap digunakan!')
      } else {
        setStatusMsg('Belum terhubung. Silakan klik tombol Hubungkan Telegram dan tekan Start di bot.')
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal memeriksa status koneksi Telegram.')
    } finally {
      setLoading(false)
    }
  }

  const handleDisconnect = async () => {
    setLoading(true)
    setErrorMsg('')
    setStatusMsg('')
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ telegram_chat_id: null, telegram_username: null })
        .eq('id', userId)

      if (error) throw error

      onTelegramUpdated(null, null)
      setStatusMsg('Koneksi Telegram berhasil diputuskan.')
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal memutuskan koneksi Telegram.')
    } finally {
      setLoading(false)
    }
  }

  const handleCopyCommand = () => {
    navigator.clipboard?.writeText(`/start ${pairingPayload}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md bg-gray-950 text-white border-gray-800 space-y-4">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
              <Send className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-white text-lg">Telegram Bot Automation</DialogTitle>
              <p className="text-xs text-gray-400">Log expenses, scan receipts & check budgets via Telegram</p>
            </div>
          </div>
        </DialogHeader>

        {errorMsg && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs p-3 rounded-xl">
            {errorMsg}
          </div>
        )}

        {statusMsg && (
          <div className="bg-sky-500/10 border border-sky-500/20 text-sky-300 text-xs p-3 rounded-xl flex items-center gap-2">
            <CheckCircle className="w-4 h-4 shrink-0" />
            {statusMsg}
          </div>
        )}

        {telegramChatId ? (
          <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
                <CheckCircle className="w-4 h-4" />
                <span>Connected to Telegram</span>
              </div>
              {telegramUsername && (
                <span className="text-xs font-mono text-emerald-300 bg-emerald-500/20 px-2 py-0.5 rounded-md">
                  @{telegramUsername}
                </span>
              )}
            </div>
            <p className="text-[11px] text-gray-400">
              Chat ID: <span className="font-mono text-gray-300">{telegramChatId}</span>
            </p>
            <div className="flex gap-2">
              <a
                href={`https://t.me/${botUsername}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open @{botUsername}
              </a>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDisconnect}
                disabled={loading}
                className="border-rose-500/30 text-rose-300 hover:bg-rose-500/10 text-xs gap-1.5"
              >
                <Unlink className="w-3.5 h-3.5" />
                Disconnect
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <a
              href={deepLinkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shadow-lg shadow-sky-600/20 transition-colors"
            >
              <Send className="w-4 h-4" />
              Hubungkan Telegram (@{botUsername})
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <div className="flex items-center justify-between gap-2 bg-gray-900 border border-gray-800 rounded-xl p-2.5">
              <code className="text-[11px] text-sky-300 font-mono truncate">/start {pairingPayload}</code>
              <button
                type="button"
                onClick={handleCopyCommand}
                className="text-[11px] text-gray-400 hover:text-white inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={handleRefreshStatus}
              disabled={loading}
              className="w-full bg-gray-900 border-gray-800 text-gray-300 hover:text-white text-xs gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Checking...' : 'Refresh Connection Status'}
            </Button>
          </div>
        )}

        <div className="border-t border-gray-800 pt-4 space-y-3">
          <div className="flex items-center gap-2 text-xs text-sky-400 font-semibold">
            <Bot className="w-4 h-4" />
            Cara Menggunakan Meyker Telegram Bot:
          </div>
          <ul className="text-[11px] text-gray-300 space-y-2 list-disc list-inside bg-gray-900/60 p-3 rounded-xl border border-gray-800">
            <li>
              Catat pengeluaran/pemasukan + tag: <code className="text-sky-300 font-mono">45k kopi #nongkrong</code>
            </li>
            <li>
              Kirim foto struk/nota untuk dipindai otomatis dengan tombol konfirmasi interaktif.
            </li>
            <li>
              Perintah cepat: <code className="text-sky-300 font-mono">/saldo</code>,{' '}
              <code className="text-sky-300 font-mono">/budget</code>,{' '}
              <code className="text-sky-300 font-mono">/rekap</code>,{' '}
              <code className="text-sky-300 font-mono">/batal</code>
            </li>
          </ul>
        </div>
      </DialogContent>
    </Dialog>
  )
}
