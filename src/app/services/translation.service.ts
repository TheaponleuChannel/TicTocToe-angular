import { Injectable, signal, computed, effect } from '@angular/core';

export type Lang = 'en' | 'km';

const STORAGE_KEY = 'ttt_lang';

const TRANSLATIONS: Record<Lang, Record<string, string>> = {
  en: {
    // Brand & Common
    'app.title': 'NEON GOMOKU',
    'app.subtitle': '5 in a Row',
    'common.back': 'BACK',
    'common.leave': 'LEAVE',
    'common.menu': 'MENU',
    'common.mainMenu': 'Main Menu',
    'common.you': 'YOU',
    'common.ai': 'AI',
    'common.host': 'HOST',
    'common.guest': 'GUEST',
    'common.or': 'OR',
    'common.send': 'SEND',
    'common.change': 'Change',
    'common.online': 'Online',
    'common.offline': 'Offline',
    'common.disconnected': 'Disconnected',
    'common.serverConnected': 'Server connected',
    'common.serverOffline': 'Server offline — run node server.js',

    // Loading
    'loading.init': 'INITIALIZING...',
    'loading.assets': 'LOADING ASSETS...',
    'loading.neon': 'CHARGING NEON...',
    'loading.ai': 'CALIBRATING AI...',
    'loading.ready': 'READY!',

    // Menu
    'menu.phrase1': 'NEON GRID EDITION',
    'menu.phrase2': '5 IN A ROW TO WIN',
    'menu.phrase3': 'OUTSMART THE MACHINE',
    'menu.phrase4': 'CLAIM THE GRID',
    'menu.winRulePrefix': 'Connect',
    'menu.winRuleHighlight': '5 in a row',
    'menu.winRuleSuffix': 'to win · Grid expands when full',
    'menu.playAi': 'Play vs AI',
    'menu.playAiHint': 'Challenge the smart machine',
    'ai.selectTitle': 'Select AI Level',
    'ai.selectSub': 'Choose how tough you want the machine to play',
    'ai.easy': 'Easy',
    'ai.easyHint': 'Relaxed play — great for beginners',
    'ai.medium': 'Medium',
    'ai.mediumHint': 'Balanced challenge & tactical blocking',
    'ai.hard': 'Hard',
    'ai.hardHint': 'Strategic master — detects forks & threats',
    'menu.playFriend': 'Play with Friend',
    'menu.playFriendHint': 'Cross-device online room',
    'menu.guide': 'How to Play',
    'menu.guideHint': 'Rules & strategy guide',
    'menu.footer': '12×12 grid · expands when full · 5 in a row wins',

    // Auth
    'auth.title': 'ENTER THE GRID',
    'auth.sub': 'Choose a callsign to play online',
    'auth.placeholder': 'YOUR CALLSIGN',
    'auth.continue': 'Continue',
    'auth.errorMin': 'Enter a callsign (min 2 characters)',

    // Lobby
    'lobby.title': 'MULTIPLAYER LOBBY',
    'lobby.welcome': 'Welcome,',
    'lobby.quickMatchTitle': 'Find Match',
    'lobby.quickMatchDesc': 'Auto-match with a random online opponent',
    'lobby.quickMatchBtn': 'Search Match',
    'lobby.searchingTitle': 'SEARCHING FOR MATCH',
    'lobby.searchingSub': 'Looking for an online opponent…',
    'lobby.cancelSearch': 'Cancel Search',
    'match.foundTitle': 'MATCH FOUND!',
    'match.vsOpponent': 'Opponent: {{name}}',
    'match.yourMark': 'Your Mark',
    'match.enterGame': 'Enter Game',
    'match.waitingReady': 'Waiting for Opponent…',
    'match.decline': 'Decline',
    'match.ready': 'Ready',
    'match.waiting': 'Waiting',
    'toast.matchDeclinedRequeue': 'Opponent declined — searching for another match…',
    'lobby.createTitle': 'Create Room',
    'lobby.createDesc': 'Generate a 6-character code and invite a friend',
    'lobby.createBtn': 'Create Room',
    'lobby.creating': 'Creating...',
    'lobby.joinTitle': 'Join Room',
    'lobby.joinDesc': "Enter your friend's room code below",
    'lobby.codePlaceholder': 'ROOM CODE',
    'lobby.joinBtn': 'Join Room',
    'lobby.joining': 'Joining...',
    'lobby.errorCode': 'Enter a 6-character room code',

    // Waiting
    'waiting.title': 'WAITING FOR OPPONENT',
    'waiting.sub': 'Share this room code with your friend',
    'waiting.roomCode': 'ROOM CODE',
    'waiting.copyCode': 'COPY CODE',
    'waiting.copied': 'COPIED!',
    'waiting.copyToast': 'Room code copied!',
    'waiting.copyFallback': 'Room code: {{code}}',
    'waiting.waitingText': 'Waiting for another player to join...',

    // Game
    'game.modeOnline': 'ONLINE',
    'game.modeAi': 'VS AI',
    'game.soundTitle': 'Toggle sound',
    'game.guideTitle': 'How to play',
    'game.restartTitle': 'Restart game',
    'game.draws': 'DRAWS',
    'game.yourTurn': 'Your Turn',
    'game.opponentTurn': "{{name}}'s Turn",
    'game.aiThinking': 'AI Thinking…',
    'game.youLabel': 'You:',
    'game.gridBadge': '{{size}}×{{size}} · 5 in a row to win',
    'game.expanding': 'EXPANDING GRID TO {{size}}×{{size}}',
    'game.waitOpponent': "Wait for your opponent's move",
    'game.sendSticker': 'Send sticker',
    'game.sendMessage': 'Send message',
    'game.typeMessage': 'Type a message...',
    'game.voiceOn': 'Voice ON',
    'game.voiceOff': 'Voice OFF',
    'game.exitTitle': 'Leave Game?',
    'game.exitMessageAi': 'Are you sure you want to exit? Your current match progress will be lost.',
    'game.exitMessageMp': 'Are you sure you want to leave? You will disconnect from the current online room.',
    'game.exitCancel': 'Stay',
    'game.exitConfirm': 'Exit Game',
    'game.opponentLeftTitle': 'Opponent Disconnected',
    'game.opponentLeftMsg': 'Your opponent left the match. Would you like to continue this board against AI?',
    'game.continueAi': 'Continue vs AI',
    'game.reconnectingTitle': 'Opponent Reconnecting…',
    'game.reconnectingSub': 'Waiting for {{name}} to reconnect. Play will resume automatically.',
    'game.reconnectingTime': 'Waiting ({{sec}}s)',
    'toast.continuedAi': '🤖 AI took over — continue playing!',

    // Quick Chat Presets
    'chat.q1': 'Well played!',
    'chat.q2': 'Why are you thinking so long?',
    'chat.q3': "I can't wait anymore!",
    'chat.q4': 'Nice move!',
    'chat.q5': 'That was risky!',
    'chat.q6': 'Your turn, champion.',
    'chat.q7': 'I saw that coming.',
    'chat.q8': 'Rematch after this?',

    // Result Overlay
    'result.draw': 'DRAW!',
    'result.victory': 'VICTORY!',
    'result.defeat': 'DEFEAT',
    'result.wins': '{{name}} WINS!',
    'result.drawSub': 'No winner — great battle!',
    'result.victorySub': 'Excellent strategy! You conquered the grid! 🎯',
    'result.defeatSub': '{{name}} won this round — you move first next match!',
    'result.winSub': 'Excellent strategy! 🎯',
    'result.playAgain': 'Play Again',
    'result.waiting': 'WAITING…',
    'result.winLine': 'Winning Line',

    // Socket Toasts
    'toast.roomCreated': 'Room created! Share the code with your friend.',
    'toast.gameStart': '⚡ Game on!',
    'toast.matchFound': '⚡ Match found! Game on!',
    'toast.gridExpanded': '⊞ Grid expanded to {{size}}×{{size}}!',
    'toast.rematch': '🔄 Rematch started!',
    'toast.rematchWaiting': '⏳ Waiting for opponent...',
    'toast.rematchRequested': '🎮 Opponent wants a rematch!',
    'toast.opponentLeft': '😢 {{name}} left the game',
    'toast.opponentDisconnected': '😢 {{name}} disconnected',
    'toast.connectError': 'Could not connect to the game server',
    'toast.roomNotFound': 'Room not found',
    'toast.roomUnavailable': 'Room is no longer available',
    'toast.notYourTurn': 'Not your turn',
    'toast.invalidMove': 'Invalid move',
    'toast.rejoined': '⚡ Reconnected to match!',
    'toast.opponentRejoined': '⚡ {{name}} reconnected!',
    'toast.sessionExpired': 'Previous room session expired',

    // Guide
    'guide.title': 'HOW TO PLAY',
    'guide.sub': 'NEON GOMOKU — Connect 5',
    'guide.backToGame': 'BACK TO GAME',
    'guide.objTitle': '🎯 Objective',
    'guide.objBody': 'Be the first player to place <strong>5 marks in a row</strong> — horizontally, vertically, or diagonally — on the grid before your opponent does.',
    'guide.rulesTitle': '📋 Basic Rules',
    'guide.rule1': 'Player <span class="x-color">X</span> always goes first',
    'guide.rule2': 'Players alternate placing their mark on any empty cell',
    'guide.rule3': 'First to get <strong>5 in a row</strong> wins the round',
    'guide.rule4': 'If the board fills with no winner — the grid <strong>expands automatically!</strong>',
    'guide.rule5': 'You cannot place a mark on an occupied cell',
    'guide.expandTitle': '⊞ Dynamic Grid Expansion',
    'guide.expandBody': 'The game starts on a <strong>12×12</strong> grid. If all cells are filled with no 5-in-a-row winner, the grid <strong>doubles in size</strong> (12→24→48). All existing pieces stay centered on the larger grid and play continues!',
    'guide.aiTitle': '🤖 VS AI Mode',
    'guide.ai1': 'You play as <span class="x-color">X</span>, and the AI plays as <span class="o-color">O</span>',
    'guide.ai2': 'AI evaluates threats — it attacks and blocks your 4-in-a-row setups',
    'guide.ai3': 'AI favors center positions and multi-directional threats',
    'guide.ai4': 'Scores persist across rounds — use ↺ to reset the current board',
    'guide.mpTitle': '🌐 Online Multiplayer',
    'guide.mp1': '<strong>Create Room</strong> → get a 6-character code → share it with your friend',
    'guide.mp2': '<strong>Join Room</strong> → enter your friend\'s code on any device',
    'guide.mp3': 'Host plays as <span class="x-color">X</span>, guest plays as <span class="o-color">O</span>',
    'guide.mp4': 'Grid expansion and quick chat sync in real time across devices',
    'guide.mp5': 'After each round, both players confirm rematch to play again',
    'guide.ctrlTitle': '🔊 Sound & Controls',
    'guide.ctrl1': '<strong>🔊 / 🔇</strong> — Toggle sound effects on or off',
    'guide.ctrl2': '<strong>EN / ខ្មែរ</strong> — Switch language between English and Khmer anytime',
    'guide.ctrl3': '<strong>↺</strong> — Reset the current board (AI mode)',
    'guide.ctrl4': '<strong>‹ MENU</strong> — Return to main menu (leaves multiplayer room)',
    'guide.tipsTitle': '💡 Strategy Tips',
    'guide.tip1': '<strong>Control the center</strong> — gives you more directions to build 5-in-a-row',
    'guide.tip2': '<strong>Create dual threats</strong> — force your opponent to block one while you win with the other',
    'guide.tip3': '<strong>Watch all diagonals</strong> — diagonal lines are easy to overlook on large grids',
    'guide.tip4': '<strong>Block open 3s & 4s early</strong> — never let your opponent form an unblockable open 4',
    'guide.winTitle': '✅ Winning Patterns',
    'guide.horizontal': 'Horizontal (5 in a row)',
    'guide.diagonal': 'Diagonal (5 in a row)',
    'guide.gotIt': "GOT IT — LET'S PLAY",
  },

  km: {
    // Brand & Common
    'app.title': 'នីអុង កូម៉ូគុ',
    'app.subtitle': 'តភ្ជាប់ ៥ ជាប់គ្នា',
    'common.back': 'ត្រឡប់',
    'common.leave': 'ចាកចេញ',
    'common.menu': 'ម៉ឺនុយ',
    'common.mainMenu': 'ម៉ឺនុយដើម',
    'common.you': 'អ្នក',
    'common.ai': 'AI',
    'common.host': 'ម្ចាស់បន្ទប់',
    'common.guest': 'ភ្ញៀវ',
    'common.or': 'ឬ',
    'common.send': 'ផ្ញើ',
    'common.change': 'ប្តូរឈ្មោះ',
    'common.online': 'អនឡាញ',
    'common.offline': 'ក្រៅបណ្តាញ',
    'common.disconnected': 'បានផ្តាច់ការតភ្ជាប់',
    'common.serverConnected': 'បានតភ្ជាប់ម៉ាស៊ីនមេ',
    'common.serverOffline': 'ម៉ាស៊ីនមេមិនដំណើរការ — សូមដំណើរការ node server.js',

    // Loading
    'loading.init': 'កំពុងចាប់ផ្តើម...',
    'loading.assets': 'កំពុងផ្ទុកទិន្នន័យ...',
    'loading.neon': 'កំពុងបញ្ចូលថាមពលនីអុង...',
    'loading.ai': 'កំពុងរៀបចំ AI...',
    'loading.ready': 'រួចរាល់!',

    // Menu
    'menu.phrase1': 'កំណែក្រឡានីអុង',
    'menu.phrase2': 'តភ្ជាប់ ៥ ជាប់គ្នាដើម្បីឈ្នះ',
    'menu.phrase3': 'ប្រកួតប្រជែងជាមួយ AI',
    'menu.phrase4': 'គ្រប់គ្រងក្រឡាហ្គេម',
    'menu.winRulePrefix': 'តភ្ជាប់',
    'menu.winRuleHighlight': '៥ ជាប់គ្នា',
    'menu.winRuleSuffix': 'ដើម្បីឈ្នះ · ក្រឡាពង្រីកដោយស្វ័យប្រវត្តិពេលពេញ',
    'menu.playAi': 'លេងជាមួយ AI',
    'menu.playAiHint': 'ប្រកួតជាមួយម៉ាស៊ីនឆ្លាតវៃ',
    'ai.selectTitle': 'ជ្រើសរើសកម្រិត AI',
    'ai.selectSub': 'ជ្រើសរើសកម្រិតលំបាកដែលអ្នកចង់ប្រកួត',
    'ai.easy': 'ងាយស្រួល',
    'ai.easyHint': 'លេងធម្មតា — សមស្របសម្រាប់អ្នកចាប់ផ្តើម',
    'ai.medium': 'មធ្យម',
    'ai.mediumHint': 'ប្រកួតមានតុល្យភាព និងចេះរារាំង',
    'ai.hard': 'ពិបាក',
    'ai.hardHint': 'កម្រិតខ្លាំង — វិភាគគំរាម និងវាយលុកឆ្លាតវៃ',
    'menu.playFriend': 'លេងជាមួយមិត្តភក្តិ',
    'menu.playFriendHint': 'បង្កើតបន្ទប់លេងអនឡាញឆ្លងឧបករណ៍',
    'menu.guide': 'របៀបលេង',
    'menu.guideHint': 'ច្បាប់ និងគន្លឹះយុទ្ធសាស្ត្រ',
    'menu.footer': 'ក្រឡា 12×12 · ពង្រីកពេលពេញ · តភ្ជាប់ ៥ ជាប់គ្នាឈ្នះ',

    // Auth
    'auth.title': 'ចូលទៅកាន់ហ្គេម',
    'auth.sub': 'ជ្រើសរើសឈ្មោះហៅក្រៅដើម្បីលេងអនឡាញ',
    'auth.placeholder': 'ឈ្មោះរបស់អ្នក',
    'auth.continue': 'បន្ត',
    'auth.errorMin': 'សូមបញ្ចូលឈ្មោះយ៉ាងតិច ២ តួអក្សរ',

    // Lobby
    'lobby.title': 'បន្ទប់លេងអនឡាញ',
    'lobby.welcome': 'សូមស្វាគមន៍,',
    'lobby.quickMatchTitle': 'ស្វែងរកការប្រកួត',
    'lobby.quickMatchDesc': 'ផ្គូផ្គងដោយស្វ័យប្រវត្តិជាមួយអ្នកលេងអនឡាញ',
    'lobby.quickMatchBtn': 'ស្វែងរកដៃគូ',
    'lobby.searchingTitle': 'កំពុងស្វែងរកដៃគូប្រកួត',
    'lobby.searchingSub': 'កំពុងរកអ្នកលេងអនឡាញផ្សេងទៀត…',
    'lobby.cancelSearch': 'បោះបង់ការស្វែងរក',
    'match.foundTitle': 'រកឃើញដៃគូហើយ!',
    'match.vsOpponent': 'ដៃគូប្រកួត៖ {{name}}',
    'match.yourMark': 'សញ្ញារបស់អ្នក',
    'match.enterGame': 'ចូលលេង',
    'match.waitingReady': 'កំពុងរង់ចាំដៃគូ…',
    'match.decline': 'បដិសេធ',
    'match.ready': 'រួចរាល់',
    'match.waiting': 'រង់ចាំ',
    'toast.matchDeclinedRequeue': 'ដៃគូបានបដិសេធ — កំពុងស្វែងរកដៃគូថ្មី…',
    'lobby.createTitle': 'បង្កើតបន្ទប់',
    'lobby.createDesc': 'បង្កើតកូដ ៦ តួអក្សរ រួចផ្ញើឱ្យមិត្តភក្តិ',
    'lobby.createBtn': 'បង្កើតបន្ទប់',
    'lobby.creating': 'កំពុងបង្កើត...',
    'lobby.joinTitle': 'ចូលរួមបន្ទប់',
    'lobby.joinDesc': 'បញ្ចូលកូដបន្ទប់របស់មិត្តភក្តិអ្នកខាងក្រោម',
    'lobby.codePlaceholder': 'កូដបន្ទប់',
    'lobby.joinBtn': 'ចូលរួមបន្ទប់',
    'lobby.joining': 'កំពុងចូលរួម...',
    'lobby.errorCode': 'សូមបញ្ចូលកូដបន្ទប់ ៦ តួអក្សរ',

    // Waiting
    'waiting.title': 'កំពុងរង់ចាំដៃគូ',
    'waiting.sub': 'ចែករំលែកកូដបន្ទប់នេះទៅកាន់មិត្តភក្តិរបស់អ្នក',
    'waiting.roomCode': 'កូដបន្ទប់',
    'waiting.copyCode': 'ចម្លងកូដ',
    'waiting.copied': 'បានចម្លង!',
    'waiting.copyToast': 'បានចម្លងកូដបន្ទប់!',
    'waiting.copyFallback': 'កូដបន្ទប់៖ {{code}}',
    'waiting.waitingText': 'កំពុងរង់ចាំអ្នកលេងម្នាក់ទៀតចូលរួម...',

    // Game
    'game.modeOnline': 'អនឡាញ',
    'game.modeAi': 'លេងជាមួយ AI',
    'game.soundTitle': 'បើក/បិទសំឡេង',
    'game.guideTitle': 'របៀបលេង',
    'game.restartTitle': 'លេងឡើងវិញ',
    'game.draws': 'ស្មើ',
    'game.yourTurn': 'វេនរបស់អ្នក',
    'game.opponentTurn': 'វេនរបស់ {{name}}',
    'game.aiThinking': 'AI កំពុងគិត…',
    'game.youLabel': 'អ្នក៖',
    'game.gridBadge': '{{size}}×{{size}} · តភ្ជាប់ ៥ ជាប់គ្នាដើម្បីឈ្នះ',
    'game.expanding': 'កំពុងពង្រីកក្រឡាទៅ {{size}}×{{size}}',
    'game.waitOpponent': 'សូមរង់ចាំវេនរបស់ដៃគូ',
    'game.sendSticker': 'ផ្ញើស្ទីគ័រ',
    'game.sendMessage': 'ផ្ញើសារ',
    'game.typeMessage': 'សរសេរសារ...',
    'game.voiceOn': 'សំឡេងនិយាយ៖ បើក',
    'game.voiceOff': 'សំឡេងនិយាយ៖ បិទ',
    'game.exitTitle': 'ចាកចេញពីការប្រកួត?',
    'game.exitMessageAi': 'តើអ្នកពិតជាចង់ចាកចេញមែនទេ? ដំណើរការប្រកួតបច្ចុប្បន្នរបស់អ្នកនឹងត្រូវបាត់បង់។',
    'game.exitMessageMp': 'តើអ្នកពិតជាចង់ចាកចេញមែនទេ? អ្នកនឹងផ្តាច់ចេញពីបន្ទប់លេងអនឡាញនេះ។',
    'game.exitCancel': 'បន្តលេង',
    'game.exitConfirm': 'ចាកចេញ',
    'game.opponentLeftTitle': 'ដៃគូបានផ្តាច់ការតភ្ជាប់',
    'game.opponentLeftMsg': 'ដៃគូរបស់អ្នកបានចាកចេញពីការប្រកួត។ តើអ្នកចង់បន្តលេងក្រឡានេះជាមួយ AI ទេ?',
    'game.continueAi': 'បន្តលេងជាមួយ AI',
    'game.reconnectingTitle': 'ដៃគូកំពុងតភ្ជាប់ឡើងវិញ…',
    'game.reconnectingSub': 'កំពុងរង់ចាំ {{name}} តភ្ជាប់មកវិញ។ ការប្រកួតនឹងបន្តដោយស្វ័យប្រវត្តិ។',
    'game.reconnectingTime': 'កំពុងរង់ចាំ ({{sec}} វិនាទី)',
    'toast.continuedAi': '🤖 AI បានជំនួសដៃគូ — បន្តលេងបាន!',

    // Quick Chat Presets
    'chat.q1': 'លេងល្អណាស់!',
    'chat.q2': 'គិតយូរម្ល៉េះ!',
    'chat.q3': 'ចាំលែងបានហើយ!',
    'chat.q4': 'ក្បាច់ល្អ!',
    'chat.q5': 'ហ៊ានដាក់ណាស់!',
    'chat.q6': 'វេនអ្នកហើយ ជើងឯក!',
    'chat.q7': 'ដឹងមុនបាត់ហើយ!',
    'chat.q8': 'លេងមួយប្រកួតទៀតទេ?',

    // Result Overlay
    'result.draw': 'ស្មើគ្នា!',
    'result.victory': 'ជ័យជម្នះ!',
    'result.defeat': 'បរាជ័យ',
    'result.wins': '{{name}} ឈ្នះ!',
    'result.drawSub': 'គ្មានអ្នកឈ្នះ — ការប្រកួតដ៏អស្ចារ្យ!',
    'result.victorySub': 'យុទ្ធសាស្ត្រដ៏ល្អឥតខ្ចោះ! អ្នកបានឈ្នះការប្រកួត! 🎯',
    'result.defeatSub': '{{name}} ឈ្នះជុំនេះ — អ្នកនឹងដាក់មុននៅជុំបន្ទាប់!',
    'result.winSub': 'យុទ្ធសាស្ត្រដ៏ល្អឥតខ្ចោះ! 🎯',
    'result.playAgain': 'លេងម្តងទៀត',
    'result.waiting': 'កំពុងរង់ចាំ…',
    'result.winLine': 'ជួរឈ្នះ',

    // Socket Toasts
    'toast.roomCreated': 'បង្កើតបន្ទប់ជោគជ័យ! ចែករំលែកកូដទៅមិត្តភក្តិ។',
    'toast.gameStart': '⚡ ចាប់ផ្តើមការប្រកួត!',
    'toast.matchFound': '⚡ រកឃើញដៃគូហើយ! ចាប់ផ្តើមប្រកួត!',
    'toast.gridExpanded': '⊞ ក្រឡាបានពង្រីកដល់ {{size}}×{{size}}!',
    'toast.rematch': '🔄 ចាប់ផ្តើមប្រកួតម្តងទៀត!',
    'toast.rematchWaiting': '⏳ កំពុងរង់ចាំដៃគូ...',
    'toast.rematchRequested': '🎮 ដៃគូចង់លេងម្តងទៀត!',
    'toast.opponentLeft': '😢 {{name}} បានចាកចេញពីហ្គេម',
    'toast.opponentDisconnected': '😢 {{name}} បានផ្តាច់ការតភ្ជាប់',
    'toast.connectError': 'មិនអាចតភ្ជាប់ទៅម៉ាស៊ីនមេហ្គេមបានទេ',
    'toast.roomNotFound': 'រកមិនឃើញបន្ទប់នេះទេ',
    'toast.roomUnavailable': 'បន្ទប់នេះមិនអាចចូលបានទេ',
    'toast.notYourTurn': 'មិនមែនវេនរបស់អ្នកទេ',
    'toast.invalidMove': 'ការដាក់មិនត្រឹមត្រូវ',
    'toast.rejoined': '⚡ បានតភ្ជាប់ទៅការប្រកួតវិញ!',
    'toast.opponentRejoined': '⚡ {{name}} បានតភ្ជាប់វិញហើយ!',
    'toast.sessionExpired': 'បន្ទប់លេងមុនបានផុតកំណត់ហើយ',

    // Guide
    'guide.title': 'របៀបលេង',
    'guide.sub': 'នីអុង កូម៉ូគុ — តភ្ជាប់ ៥ ជាប់គ្នា',
    'guide.backToGame': 'ត្រឡប់ទៅការប្រកួត',
    'guide.objTitle': '🎯 គោលបំណង',
    'guide.objBody': 'ធ្វើជាអ្នកលេងដំបូងដែលដាក់សញ្ញា <strong>៥ ជាប់គ្នា</strong> — តាមជួរដេក ជួរឈរ ឬអង្កត់ទ្រូង — មុនដៃគូរបស់អ្នក។',
    'guide.rulesTitle': '📋 ច្បាប់មូលដ្ឋាន',
    'guide.rule1': 'អ្នកលេង <span class="x-color">X</span> តែងតែចាប់ផ្តើមមុន',
    'guide.rule2': 'អ្នកលេងប្តូរវេនគ្នាដាក់សញ្ញាលើក្រឡាទំនេរណាមួយ',
    'guide.rule3': 'អ្នកណាបាន <strong>៥ ជាប់គ្នា</strong> មុនគេនឹងឈ្នះ',
    'guide.rule4': 'បើក្រឡាពេញដោយគ្មានអ្នកឈ្នះ — ក្រឡានឹង <strong>ពង្រីកដោយស្វ័យប្រវត្តិ!</strong>',
    'guide.rule5': 'មិនអាចដាក់លើក្រឡាដែលមានសញ្ញារួចហើយទេ',
    'guide.expandTitle': '⊞ ការពង្រីកក្រឡាដោយស្វ័យប្រវត្តិ',
    'guide.expandBody': 'ហ្គេមចាប់ផ្តើមលើក្រឡា <strong>12×12</strong>។ ប្រសិនបើក្រឡាទាំងអស់ពេញដោយគ្មានអ្នកឈ្នះ ក្រឡានឹង <strong>ពង្រីកទ្វេដង</strong> (12→24→48)។ សញ្ញាទាំងអស់នឹងស្ថិតនៅកណ្តាល ហើយការប្រកួតបន្តទៅមុខ!',
    'guide.aiTitle': '🤖 លេងជាមួយ AI',
    'guide.ai1': 'អ្នកលេងជា <span class="x-color">X</span> ហើយ AI លេងជា <span class="o-color">O</span>',
    'guide.ai2': 'AI ចេះវិភាគ — វានឹងវាយប្រហារ និងរារាំងពេលអ្នកជិតឈ្នះ',
    'guide.ai3': 'AI ចូលចិត្តគ្រប់គ្រងកណ្តាល និងបង្កើតគំរាមច្រើនទិសដៅ',
    'guide.ai4': 'ពិន្ទុត្រូវបានរក្សាទុក — ចុច ↺ ដើម្បីចាប់ផ្តើមក្រឡាថ្មី',
    'guide.mpTitle': '🌐 លេងអនឡាញជាមួយមិត្តភក្តិ',
    'guide.mp1': '<strong>បង្កើតបន្ទប់</strong> → ទទួលបានកូដ ៦ តួអក្សរ → ផ្ញើឱ្យមិត្តភក្តិ',
    'guide.mp2': '<strong>ចូលរួមបន្ទប់</strong> → បញ្ចូលកូដមិត្តភក្តិលើឧបករណ៍ណាមួយ',
    'guide.mp3': 'ម្ចាស់បន្ទប់ជា <span class="x-color">X</span> ហើយភ្ញៀវជា <span class="o-color">O</span>',
    'guide.mp4': 'ការពង្រីកក្រឡា និងសារជជែកភ្លាមៗធ្វើសមកាលកម្មទាន់ពេលវេលា',
    'guide.mp5': 'បន្ទាប់ពីចប់មួយប្រកួត អ្នកលេងទាំងពីរត្រូវយល់ព្រមដើម្បីលេងម្តងទៀត',
    'guide.ctrlTitle': '🔊 សំឡេង និងប៊ូតុងបញ្ជា',
    'guide.ctrl1': '<strong>🔊 / 🔇</strong> — បើក ឬបិទសំឡេងហ្គេម',
    'guide.ctrl2': '<strong>EN / ខ្មែរ</strong> — ប្តូរភាសារវាងអង់គ្លេស និងខ្មែរបានគ្រប់ពេល',
    'guide.ctrl3': '<strong>↺</strong> — ចាប់ផ្តើមក្រឡាថ្មី (សម្រាប់លេងជាមួយ AI)',
    'guide.ctrl4': '<strong>‹ ម៉ឺនុយ</strong> — ត្រឡប់ទៅម៉ឺនុយដើម (ចាកចេញពីបន្ទប់អនឡាញ)',
    'guide.tipsTitle': '💡 គន្លឹះយុទ្ធសាស្ត្រ',
    'guide.tip1': '<strong>គ្រប់គ្រងកណ្តាល</strong> — មានទិសដៅច្រើនសម្រាប់តភ្ជាប់ ៥ ជាប់គ្នា',
    'guide.tip2': '<strong>បង្កើតការគំរាមពីរផ្លូវ</strong> — បង្ខំឱ្យដៃគូរារាំងមួយ ហើយអ្នកឈ្នះផ្លូវមួយទៀត',
    'guide.tip3': '<strong>ប្រយ័ត្នអង្កត់ទ្រូង</strong> — ជួរទ្រូងងាយនឹងមើលរំលងលើក្រឡាធំ',
    'guide.tip4': '<strong>រារាំង ៣ ឬ ៤ ជាប់គ្នាឱ្យទាន់</strong> — កុំឱ្យដៃគូបង្កើត ៤ បើកមុខទាំងសងខាង',
    'guide.winTitle': '✅ គំរូឈ្នះ',
    'guide.horizontal': 'ជួរដេក (៥ ជាប់គ្នា)',
    'guide.diagonal': 'អង្កត់ទ្រូង (៥ ជាប់គ្នា)',
    'guide.gotIt': 'យល់ហើយ — ចាប់ផ្តើមលេង',
  },
};

@Injectable({ providedIn: 'root' })
export class TranslationService {
  private readonly _lang = signal<Lang>(this.loadSavedLang());
  readonly lang = this._lang.asReadonly();
  readonly isKhmer = computed(() => this._lang() === 'km');

  constructor() {
    effect(() => {
      const current = this._lang();
      if (typeof document !== 'undefined') {
        document.documentElement.lang = current;
        document.body.classList.toggle('lang-km', current === 'km');
      }
      try {
        localStorage.setItem(STORAGE_KEY, current);
      } catch {
        // ignore storage restrictions
      }
    });
  }

  setLang(lang: Lang): void {
    if (this._lang() !== lang) {
      this._lang.set(lang);
    }
  }

  toggle(): void {
    this._lang.update(l => (l === 'en' ? 'km' : 'en'));
  }

  t(key: string, params?: Record<string, string | number>): string {
    const dict = TRANSLATIONS[this._lang()] ?? TRANSLATIONS.en;
    let text = dict[key] ?? TRANSLATIONS.en[key] ?? key;
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        text = text.replace(new RegExp(`\\{\\{${k}\\}\\}`, 'g'), String(v));
      }
    }
    return text;
  }

  private loadSavedLang(): Lang {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'km' || saved === 'en') return saved;
    } catch {
      // ignore
    }
    return 'en';
  }
}
