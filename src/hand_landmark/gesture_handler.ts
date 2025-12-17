import { HandGesture, HandInfo } from './detector'

// WebSocket数据类型定义
enum WsDataType {
  // 系统消息类型
  INFO = 'info',
  SUCCESS = 'success',
  WARNING = 'warning',
  ERROR = 'error',

  // 鼠标操作类型
  MOUSE_MOVE = 'mouse_move',
  MOUSE_CLICK = 'mouse_click',
  MOUSE_SCROLL_UP = 'mouse_scroll_up',
  MOUSE_SCROLL_DOWN = 'mouse_scroll_down',

  // 键盘操作类型
  SEND_KEYS = 'send_keys',

  // 语音操作类型
  VOICE_RECORD = 'voice_record',
  VOICE_STOP = 'voice_stop',
}

interface WsData {
  type: WsDataType
  msg?: string
  duration?: number
  title?: string
  data?: {
    x?: number
    y?: number
    key_str?: string
  }
}

/**
 * 动作触发器类 - 负责发送操作命令到系统
 * 主要职责：
 * 1. 维护WebSocket连接
 * 2. 提供各种操作方法（移动鼠标、点击等）
 * 3. 发送通知
 */
export class TriggerAction {
  private ws: WebSocket | null = null
  private connectionAttempts: number = 0
  private maxRetries: number = 10 // 增加重试次数
  private reconnectInterval: number = 1000 // 重连间隔（毫秒）
  private lastReconnectTime: number = 0
  private minReconnectInterval: number = 5000 // 最小重连间隔

  constructor() {
    this.connectWebSocket()
  }

  private connectWebSocket() {
    const now = Date.now()
    
    // 避免过于频繁的重连尝试
    if (now - this.lastReconnectTime < this.minReconnectInterval) {
      console.log('跳过重连尝试，距离上次重连时间太短')
      return
    }
    
    this.lastReconnectTime = now
    
    // 如果达到最大重试次数，则不再尝试连接
    if (this.connectionAttempts >= this.maxRetries) {
      console.error('WebSocket连接尝试次数已达上限，停止重连')
      return
    }

    this.connectionAttempts++
    console.log(`尝试第${this.connectionAttempts}次连接WebSocket服务器...`)
    
    try {
      this.ws = new WebSocket('ws://127.0.0.1:62334/ws_lazyeat')
      
      this.ws.onopen = (event) => {
        console.log('WebSocket连接成功', event)
        this.connectionAttempts = 0 // 重置重试次数
      }
      
      this.ws.onclose = (event) => {
        console.log('WebSocket连接关闭', event)
        this.ws = null
        // 只有在不是因为达到最大重试次数的情况下才尝试重连
        if (this.connectionAttempts < this.maxRetries) {
          console.log(`WebSocket连接关闭，${this.reconnectInterval}ms后尝试重新连接...`)
          setTimeout(() => this.connectWebSocket(), this.reconnectInterval)
        }
      }
      
      this.ws.onerror = (error) => {
        console.error('WebSocket错误:', error)
        // 不立即关闭，让onclose处理重连逻辑
      }
    } catch (error) {
      console.error('创建WebSocket实例失败:', error)
      this.ws = null
      if (this.connectionAttempts < this.maxRetries) {
        console.log(`创建WebSocket实例失败，${this.reconnectInterval}ms后尝试重新连接...`)
        setTimeout(() => this.connectWebSocket(), this.reconnectInterval)
      }
    }
  }

  private send(data: { type: WsDataType } & Partial<Omit<WsData, 'type'>>) {
    const message: WsData = {
      type: data.type,
      msg: data.msg || '',
      title: data.title || 'Gesture Control',
      duration: data.duration || 1,
      data: data.data || {},
    }
    
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message))
      // console.log('发送WebSocket消息:', message) // 减少日志输出以提高性能
    } else {
      // 只在连接断开时输出警告，避免日志过多
      if (this.ws && this.ws.readyState !== WebSocket.CONNECTING) {
        console.warn('WebSocket未连接，无法发送消息。当前状态:', this.ws?.readyState)
      }
    }
  }

  moveMouse(x: number, y: number) {
    this.send({
      type: WsDataType.MOUSE_MOVE,
      data: { x, y },
    })
  }

  clickMouse() {
    this.send({
      type: WsDataType.MOUSE_CLICK,
    })
  }

  scrollUp() {
    this.send({
      type: WsDataType.MOUSE_SCROLL_UP,
    })
  }

  scrollDown() {
    this.send({
      type: WsDataType.MOUSE_SCROLL_DOWN,
    })
  }

  sendKeys(key_str: string) {
    this.send({
      type: WsDataType.SEND_KEYS,
      data: { key_str },
    })
  }

  voiceRecord() {
    this.send({
      type: WsDataType.VOICE_RECORD,
    })
  }

  voiceStop() {
    this.send({
      type: WsDataType.VOICE_STOP,
    })
  }
}

/**
 * 手势处理器类 - 负责将手势转换为具体操作
 * 主要职责:
 * 1. 接收识别到的手势类型
 * 2. 根据手势执行相应动作
 * 3. 处理防抖和连续手势确认
 */
export class GestureHandler {
  private triggerAction: TriggerAction = new TriggerAction()
  private lastGesture: HandGesture | null = null
  private gestureStartTime: number = 0
  private gestureTimeout: NodeJS.Timeout | null = null
  private readonly GESTURE_DURATION_THRESHOLD = 1000 // 1秒阈值
  
  // 回调函数相关属性
  private currentGestureCallback?: (gesture: HandGesture) => void
  private clickCallback?: () => void
  private scrollCallback?: (direction: 'up' | 'down') => void

  // 屏幕和位置相关属性
  private screen_width: number = window.screen.width
  private screen_height: number = window.screen.height
  private prev_loc_x: number = 0
  private prev_loc_y: number = 0
  private smoothening: number = 10

  // 时间控制相关属性
  private lastClickTime: number = 0
  private CLICK_INTERVAL: number = 500
  private lastScrollTime: number = 0
  private SCROLL_INTERVAL: number = 50
  private lastFullScreenTime: number = 0
  private FULL_SCREEN_INTERVAL: number = 1000
  private lastDeleteTime: number = 0

  // 手势跟踪相关属性
  private prev_three_fingers_y: number = 0
  private prev_scroll2_y: number = 0
  private voice_recording: boolean = false
  private previousGesture: HandGesture | null = null
  private previousGestureCount: number = 0
  private minGestureCount: number = 3
  private lastY: number = 0

  constructor() {
    // 注意：原代码中这里调用了this.connectWebSocket()，但TriggerAction类中没有这个方法
    // 我们将在TriggerAction构造函数中处理WebSocket连接
  }

  // 注册当前手势更新回调
  setCurrentGestureCallback(callback: (gesture: HandGesture) => void) {
    this.currentGestureCallback = callback
  }

  // 注册滚动回调
  setScrollCallback(callback: (direction: 'up' | 'down') => void) {
    this.scrollCallback = callback
  }

  // 注册点击回调
  setClickCallback(callback: () => void) {
    this.clickCallback = callback
  }

  // 更新当前手势显示
  updateCurrentGesture(gesture: HandGesture) {
    if (this.currentGestureCallback) {
      this.currentGestureCallback(gesture)
    }
  }

  /**
   * 处理食指上举手势 - 鼠标移动
   */
  private handleIndexFingerUp(hand: HandInfo) {
    const indexTip = this.getFingerTip(hand, 1) // 食指指尖
    if (!indexTip) return

    try {
      // 将 hand 的坐标转换为视频坐标
      const video_x = 640 - indexTip.x * 640
      const video_y = indexTip.y * 480

      /**
       * 辅助方法：将值从一个范围映射到另一个范围
       */
      function mapRange(
        value: number,
        fromMin: number,
        fromMax: number,
        toMin: number,
        toMax: number
      ): number {
        return (
          ((value - fromMin) * (toMax - toMin)) / (fromMax - fromMin) + toMin
        )
      }

      // 将视频坐标映射到屏幕坐标
      // 由于 x 轴方向相反，所以需要翻转
      let screenX = mapRange(
        video_x,
        100,  // 调整边缘区域，避免边缘过于敏感
        540,
        0,
        this.screen_width
      )

      let screenY = mapRange(
        video_y,
        100,  // 调整垂直边缘区域
        380,
        0,
        this.screen_height
      )

      // 应用平滑处理
      screenX =
        this.prev_loc_x + (screenX - this.prev_loc_x) / this.smoothening
      screenY =
        this.prev_loc_y + (screenY - this.prev_loc_y) / this.smoothening

      this.prev_loc_x = screenX
      this.prev_loc_y = screenY

      // 移动鼠标
      // console.log(`移动鼠标到位置: (${screenX}, ${screenY})`) // 减少日志输出
      this.triggerAction.moveMouse(screenX, screenY)
    } catch (error) {
      console.error('处理鼠标移动失败:', error)
    }
  }

  /**
   * 处理食指和中指同时竖起手势 - 鼠标左键点击
   */
  private handleMouseClick() {
    const now = Date.now()
    if (now - this.lastClickTime < this.CLICK_INTERVAL) {
      return
    }
    this.lastClickTime = now

    console.log('执行鼠标点击')
    this.triggerAction.clickMouse()
    
    // 触发点击回调
    if (this.clickCallback) {
      this.clickCallback()
    }
  }

  /**
   * 处理三根手指同时竖起手势 - 滚动屏幕
   */
  private handleScroll(hand: HandInfo) {
    const indexTip = this.getFingerTip(hand, 1)
    const middleTip = this.getFingerTip(hand, 2)
    const ringTip = this.getFingerTip(hand, 3)
    if (!indexTip || !middleTip || !ringTip) {
      this.prev_three_fingers_y = 0
      return
    }

    const now = Date.now()
    if (now - this.lastScrollTime < this.SCROLL_INTERVAL) {
      return
    }
    this.lastScrollTime = now

    // 计算三根手指的平均 Y 坐标
    const currentY = (indexTip.y + middleTip.y + ringTip.y) / 3

    // 如果是第一次检测到手势，记录当前 Y 坐标
    if (this.prev_three_fingers_y === 0) {
      this.prev_three_fingers_y = currentY
      return
    }

    // 计算 Y 坐标的变化
    const deltaY = currentY - this.prev_three_fingers_y

    // 如果变化超过阈值，则触发滚动
    if (Math.abs(deltaY) > 0.008) {
      if (deltaY < 0) {
        // 手指向上移动，向上滚动
        console.log('向上滚动')
        this.triggerAction.scrollUp()
        // 调用滚动回调
        if (this.scrollCallback) {
          this.scrollCallback('up')
        }
      } else {
        // 手指向下移动，向下滚动
        console.log('向下滚动')
        this.triggerAction.scrollDown()
        // 调用滚动回调
        if (this.scrollCallback) {
          this.scrollCallback('down')
        }
      }
      // 更新上一次的 Y 坐标
      this.prev_three_fingers_y = currentY
    }
  }

  // 拇指和食指捏合，滚动屏幕
  private handleScroll2(hand: HandInfo) {
    const indexTip = this.getFingerTip(hand, 1)
    const thumbTip = this.getFingerTip(hand, 0)
    if (!indexTip || !thumbTip) {
      this.prev_scroll2_y = 0
      return
    }

    const now = Date.now()
    if (now - this.lastScrollTime < this.SCROLL_INTERVAL) {
      return
    }
    this.lastScrollTime = now

    // 计算食指和拇指的距离
    const distance = Math.sqrt(
      (indexTip.x - thumbTip.x) ** 2 + (indexTip.y - thumbTip.y) ** 2
    )

    console.log('当前食指和拇指距离', distance)

    // 如果距离大于阈值，说明没有捏合，重置上一次的 Y 坐标
    if (distance > 0.1) {
      this.prev_scroll2_y = 0
      return
    }

    // 如果是第一次检测到捏合，记录当前 Y 坐标
    if (this.prev_scroll2_y === 0) {
      this.prev_scroll2_y = indexTip.y
      return
    }

    // 计算 Y
    const deltaY = indexTip.y - this.prev_scroll2_y

    // 如果变化超过阈值，则触发滚动
    if (Math.abs(deltaY) > 0.008) {
      if (deltaY < 0) {
        // 手指向上移动，向上滚动
        console.log('向上滚动(捏合)')
        this.triggerAction.scrollUp()
        // 调用滚动回调
        if (this.scrollCallback) {
          this.scrollCallback('up')
        }
      } else {
        // 手指向下移动，向下滚动
        console.log('向下滚动(捏合)')
        this.triggerAction.scrollDown()
        // 调用滚动回调
        if (this.scrollCallback) {
          this.scrollCallback('down')
        }
      }
      // 更新上一次的 Y 坐标
      this.prev_scroll2_y = indexTip.y
    }
  }

  /**
   * 处理四根手指同时竖起手势 - 发送快捷键
   */
  private handleFourFingers() {
    try {
      const key_str = 'f'
      const now = Date.now()
      if (now - this.lastFullScreenTime < this.FULL_SCREEN_INTERVAL) {
        return
      }
      this.lastFullScreenTime = now

      console.log('发送按键:', key_str)
      this.triggerAction.sendKeys(key_str)
    } catch (error) {
      console.error('处理四指手势失败:', error)
    }
  }

  /**
   * 处理拇指和小指同时竖起手势 - 开始语音识别
   */
  async handleVoiceStart() {
    if (this.voice_recording) {
      return
    }
    this.voice_recording = true
    console.log('开始语音识别')
    this.triggerAction.voiceRecord()
  }

  /**
   * 处理拳头手势 - 停止语音识别
   */
  async handleVoiceStop() {
    if (!this.voice_recording) {
      return
    }
    this.voice_recording = false
    console.log('停止语音识别')
    this.triggerAction.voiceStop()
  }

  /**
   * 处理删除手势
   */
  private handleDelete() {
    const now = Date.now()
    if (now - this.lastDeleteTime < 300) {
      return
    }
    this.lastDeleteTime = now
    console.log('发送退格键')
    this.triggerAction.sendKeys('backspace')
  }

  /**
   * 处理停止手势
   */
  async handleStopGesture(): Promise<void> {
    console.log('处理停止手势')
  }

  /**
   * 获取手指尖点
   */
  private getFingerTip(hand: HandInfo, fingerIndex: number) {
    if (!hand) return null

    const tipIndices = [4, 8, 12, 16, 20]
    return hand.landmarks[tipIndices[fingerIndex]]
  }

  /**
   * 处理手势
   */
  handleGesture(gesture: HandGesture, hand: HandInfo) {
    // 更新手势连续性计数
    if (gesture === this.previousGesture) {
      this.previousGestureCount++
    } else {
      this.previousGesture = gesture
      this.previousGestureCount = 1
    }

    console.log(`检测到手势: ${gesture}, 连续次数: ${this.previousGestureCount}`)

    // 首先处理停止手势
    if (gesture === HandGesture.STOP_GESTURE) {
      if (hand.categoryName === 'Open_Palm') {
        this.handleStopGesture()
      }
      return
    }

    // 鼠标移动手势直接执行，不需要连续确认
    if (gesture === HandGesture.ONLY_INDEX_UP) {
      this.handleIndexFingerUp(hand)
      return
    }

    // 其他手势需要连续确认才执行
    if (this.previousGestureCount >= this.minGestureCount) {
      console.log(`手势已确认: ${gesture}`)
      switch (gesture) {
        case HandGesture.ROCK_GESTURE:
        case HandGesture.INDEX_AND_MIDDLE_UP:
          this.handleMouseClick()
          break
        case HandGesture.SCROLL_GESTURE_2:
          this.handleScroll2(hand)
          break
        // case HandGesture.THREE_FINGERS_UP:
        //   this.handleScroll(hand)
        //   break
        case HandGesture.FOUR_FINGERS_UP:
          this.handleFourFingers()
          break
        case HandGesture.VOICE_GESTURE_START:
          this.handleVoiceStart()
          break
        case HandGesture.DELETE_GESTURE:
          this.handleDelete()
          break
      }
    }

    // 滚动处理（针对SCROLL_GESTURE_2）
    else if (
      gesture === HandGesture.SCROLL_GESTURE_2 &&
      this.scrollCallback
    ) {
      // 计算手部垂直移动距离
      const deltaY = (hand.landmarks[0].y - this.lastY) * 100
      // 根据deltaY的正负值确定滚动方向
      this.scrollCallback(deltaY > 0 ? 'down' : 'up')
      this.lastY = hand.landmarks[0].y
    }
  }
}
