import { app, shell, BrowserWindow, Menu, ipcMain, nativeTheme } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { registerIpcHandlers } from './ipc-handlers'
import { appMenuTemplate } from './menus'

const windowBackground = (): string => (nativeTheme.shouldUseDarkColors ? '#191919' : '#ffffff')

function createWindow(): BrowserWindow {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 960,
    minHeight: 640,
    show: false,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 18 },
    backgroundColor: windowBackground(),
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  // On macOS the app outlives a closed window, so skip destroyed ones.
  nativeTheme.on('updated', () => {
    if (!mainWindow.isDestroyed()) mainWindow.setBackgroundColor(windowBackground())
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}

let overlayWindow: BrowserWindow | null = null

function createOverlayWindow(): BrowserWindow {
  const overlay = new BrowserWindow({
    width: 320,
    height: 220,
    resizable: false,
    alwaysOnTop: true,
    frame: false,
    transparent: true,
    skipTaskbar: true,
    hasShadow: true,
    show: false,
    vibrancy: 'under-window',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  // Follow the user across desktops/Spaces instead of staying on the one it opened on.
  // skipTransformProcessType keeps the dock icon from vanishing while this is applied.
  overlay.setVisibleOnAllWorkspaces(true, {
    visibleOnFullScreen: true,
    skipTransformProcessType: true
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    overlay.loadURL(`${process.env['ELECTRON_RENDERER_URL']}?overlay=1`)
  } else {
    overlay.loadFile(join(__dirname, '../renderer/index.html'), {
      query: { overlay: '1' }
    })
  }

  overlay.on('closed', () => {
    overlayWindow = null
  })

  return overlay
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // Open or close DevTools with F12 (dev only). Not registered in production, where the
  // optimizer preventDefaults Cmd+R and would block the Start/Stop Recording menu accelerator.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  if (is.dev) {
    app.on('browser-window-created', (_, window) => {
      optimizer.watchWindowShortcuts(window)
    })
  }

  const mainWindow = createWindow()
  Menu.setApplicationMenu(
    Menu.buildFromTemplate(
      appMenuTemplate((command) => {
        if (!mainWindow.isDestroyed()) mainWindow.webContents.send('menu:command', command)
      }, is.dev)
    )
  )
  const { updateCheckerService, meetingDetector } = registerIpcHandlers(mainWindow)
  updateCheckerService.start()

  app.on('before-quit', () => {
    updateCheckerService.stop()
    meetingDetector.stop()
  })

  ipcMain.on('overlay:show', () => {
    try {
      if (!overlayWindow) {
        overlayWindow = createOverlayWindow()
      }
      overlayWindow?.showInactive()
    } catch (error) {
      console.error('Failed to show overlay:', error)
      overlayWindow = null
    }
  })

  ipcMain.on('overlay:hide', () => {
    overlayWindow?.hide()
  })

  ipcMain.on('overlay:destroy', () => {
    overlayWindow?.close()
    overlayWindow = null
  })

  mainWindow.on('blur', () => {
    mainWindow.webContents.send('window:blur')
  })

  mainWindow.on('focus', () => {
    mainWindow.webContents.send('window:focus')
    overlayWindow?.hide()
  })

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
