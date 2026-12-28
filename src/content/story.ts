// Every line has to work both ways: `first` is what a new player will think, `second` is what's really going on.
// Talk about "Grandpa", never to him, and don't follow it with "he" or "his". That gives the twist away.
export interface Line { speaker: 'wren' | 'tomas'; text: string; first: string; second: string }
const wren = (text: string, first: string, second: string): Line => ({ speaker: 'wren', text, first, second });

export const LINES = {
  'intro.0': wren('You want the carnival one again? Go on, then. Budge up.', 'A child has asked for the same bedtime story.', 'Tomas has asked for the same story.'),
  'intro.1': wren('Close your eyes. Properly, I can see you peeking.', 'Teasing a child.', 'Teasing Tomas, who used to say it to Wren.'),
  'intro.2': wren('So. Picture a field in the pouring rain, and not a soul for miles.', 'The start of a tale.', "Tomas's own opening, given back to him."),
  'intro.3': wren('Then one night, somebody starts hanging up lights...', 'Building suspense.', 'The somebody is Tomas.'),
  'intro.4': wren("...and by morning there's a whole carnival.", 'The tale comes alive.', 'He is there again.'),

  // Chapter 1
  'step.start': wren("Grandpa built all of this to make somebody small laugh. Careful where you put your feet.", 'Grandpa boasts about himself, already smirking.', 'Wren tells Tomas what he made, and for whom.'),
  'step.fall': wren('Ha! Gets you every time, that one.', 'Grandpa enjoys catching the child.', 'It is his own joke, and it still works on him.'),
  'light.first': wren("See that lantern? That's where you went down. Grab it, it'll give you a lift.", 'A tip.', 'Each try leaves Tomas something to find his way by.'),
  'step.after': wren("And everybody forgets there's a second one.", 'A showman proud of his second trick.', 'Wren hears what they have just said.'),
  // the first time each thing goes for him
  'meet.mallet': wren("Mind the mallet! Let it have its swing, then walk on past.", 'A tip, and a bit late.', 'How to be around a bad moment: let it go by.'),
  'meet.nails': wren("Oh. That's where the nails went. They pop up when you get close, so hop over.", 'The lost nails turn up, and it is funny.', 'Lost things turn up where nobody would look.'),
  'meet.corks': wren("Somebody's still playing the duck shoot. Wait for a cork to go by, then run.", 'A tip about the stall.', 'The fair goes on in his head after it has closed.'),
  'meet.dark': wren("There go the lights. Stand by a lamp, or a lantern you left. They come back.", 'A tip for a child who does not like the dark.', 'What Wren says when Tomas loses his way: stay by something you know.'),
  'meet.words': wren("Mind the words. Keep your feet on the ground and let them go over your head.", 'A tip, from somebody who is ashamed of having shouted them.', 'How Wren got through being shouted at.'),
  'meet.pendulum': wren("It only goes back and forth, that thing. Wait till it's gone by, there's plenty of time.", 'A tip about the pendulum.', 'Wren does not hurry him.'),
  'step.floor': wren("You can relax, that bit's just floor.", 'A joke.', "Wren using Tomas's timing."),
  'horses': wren("Hop on the horses. They're slower than they look.", 'Encouraging a child.', 'Encouraging Tomas.'),
  'gap.start': wren("Don't rush this one. It spooks easily.", 'A hint.', 'How to be with someone who is confused.'),
  'gap.back': wren('There, it came back. You just have to give it a minute.', 'A hint about the platform.', "How Wren has learned to wait for Tomas's words."),
  'gap.kind': wren("Stay on, it'll take you across.", 'A hint about the ferry.', 'Stay with me.'),
  'draw.build': wren('You and me built that floor, all by ourselves. We lost half the nails doing it.', 'A fond memory. Whoever is talking helped to build it, so this is Grandpa and not a parent.', 'Wren was holding the nails. The drawing says so.'),
  'coat': wren("That coat's miles too big, but it's brilliant in the wind. Open it up!", 'Teasing a child in a borrowed coat.', "Tomas's old showman's coat."),
  'balloon.start': wren("There's that balloon! Quick, before it gets away.", 'Grandpa points out the prize.', 'What Tomas keeps looking for.'),
  'balloon.near': wren('Oh, so close!', 'Cheering.', 'Tomas almost reached the memory.'),
  'wheel.top': wren("Grandpa's never liked heights. But somebody small kept asking, so up we came.", 'He did it for you.', 'You did it for me.'),
  'wheel.down': wren("I know, it's a long way down. Open your coat and jump. You'll be fine.", 'Daring a child to jump.', 'Trust me.'),
  'sign.start': wren("Don't believe the sign. Grandpa painted that one for a laugh.", 'Grandpa admits it, delighted.', 'Wren teases Tomas, who painted it.'),
  'sign.fall': wren('You took the easy way! Everybody takes the easy way.', 'Grandpa is delighted.', 'Tomas always does, in this story.'),
  'sign.hard': wren("It's harder up here, but at least it's honest.", 'Advice about the path.', "Wren's reason for visiting."),
  'drum.start': wren("Stripes throw you, stars hold you. That's all anybody needs to know about drums.", 'A showman explains his trade.', 'What Tomas taught Wren, given back to him.'),
  'all.start': wren("Last room of the Funhouse, and every single trick is in it. Good luck!", 'Grandpa boasting about himself.', 'Wren is proud of him.'),
  'bench': wren("Sit down for a bit if you're tired. I'm in no hurry.", 'Kindness to a child.', 'Kindness to Tomas.'),
  'rain': wren('It poured on opening night. We had one coat between the two of us, and it was still the best night.', 'A shared memory.', 'The same memory, from the other side of the coat.'),
  'all.glove': wren("HA! Oh, I'd forgotten about the glove!", 'Grandpa is thrilled.', 'For a moment Wren is a child again.'),

  // hill after chapter 1
  'light.sky': wren('Look at all those lanterns. You left one burning every time you fell.', 'A pretty reward for trying.', 'Every light is one time Tomas tried.'),
  'promise': wren("If you ever get lost in there, stay where you are. I'll come and find you. Promise.", 'What a grandfather tells a small child at a fair.', "Tomas's own promise, given back to him. The ending depends on it."),
  'hill.on': wren("You're not sleepy yet, are you? Good. The next bit's my favourite.", 'Staying up late together.', 'Wren wants more time with him.'),

  // Chapter 2
  'mid.open': wren("This is the Midway. Mum did the tickets, and nobody got in free. Not even us.", "Grandpa calls her Mum, as you do to her child.", "Mum is Ana, Tomas's daughter. The sign in the next room has her name, so that it is known before Chapter 4."),
  'mid.again': wren('Hang on, have I told you about this floor already?', 'He is getting forgetful.', 'A gentle way to ask whether Tomas remembers.'),
  'mid.whale': wren("I could have sworn that said 'wheel' a second ago.", 'A joke about the sign.', 'Tomas read it wrong. Wren plays along.'),
  'mid.bell': wren("Want to know a secret? Grandpa only ever rang that bell with a magnet in one shoe.", 'A confession.', 'A secret Tomas once told Wren.'),
  'duck.start': wren("What noise does a duck make? No, that's a cow! I'll allow it.", 'A game with a small child.', 'The same game, the other way round.'),
  'duck.fish': wren('We won a goldfish here and called it the Admiral. It would only eat toast.', 'A silly family story.', 'The story Tomas never gets tired of.'),
  'lake.start': wren("Half of these aren't really there. Have a look in the water before you jump.", 'A hint.', 'What is really there is under the surface.'),
  'lake.mirror': wren("You look taller in the water, don't you? Don't worry, it's still you.", 'A funhouse joke.', 'Tomas does not always know his own reflection.'),
  'dim.start': wren("These bulbs are ancient. If one goes out, just wait for it. It'll come back.", 'A hint about the platforms.', 'Wren, waiting for Tomas to come back for a moment.'),
  'dim.light': wren('Look, it stays lit where you left your lantern.', 'A hint about lanterns.', 'What they have gone over together stays longest.'),
  'dim.hat': wren("That's not the right hat! At least, I don't think that's the right hat.", 'A joke about the drawing.', 'Tomas is sure it is. Wren decides not to argue.'),
  'heart.start': wren("Stripes, stars, stars, stripes. Say it with me. You'll know these by heart in no time.", 'Teaching a child a rule.', 'Going over it with Tomas, who taught it to Wren.'),
  'heart.run': wren("The big clock's got loose! Don't think about it, just go. Your feet know the way.", 'A chase, for fun.', 'What the hands and feet have learned stays longest. He does better when he does not have to think.'),
  'heart.pick': wren("Just the one this time, mind. Which one's yours?", 'A dare: one drum falls as soon as you choose the other.', 'Two things to choose from, never more. It is how Wren asks him anything now.'),
  'drum.wrong': wren("No, stars throw you and stripes hold you. It's always been that way round. Hasn't it?", 'Grandpa has muddled his own rule.', 'Tomas is sure of it. Wren does not argue.'),
  'ball.start': wren("Oh no, they're all red. How are we supposed to know which one's yours?", 'Pick the right balloon.', 'Tomas is looking for one child.'),
  'ball.wrong': wren('Not that one! Never mind, it got you higher.', 'Encouragement.', 'He has the wrong name again. Wren lets it go.'),
  'ball.slippers': wren("Whose slippers are those? They're a long way from home.", 'A silly thing to find at a carnival.', 'They are his.'),
  'ball.finds': wren("Stop chasing it for a second. Just stand still. See? It's coming to you.", 'A calm lesson.', 'The promise, kept early.'),

  // hill after chapter 2
  'hill.word': wren('Did you just call the big wheel the moon? I like that. Let\'s call it the moon.', 'A child gives a sweet wrong answer.', 'Tomas has lost the word for the thing he built.'),
  'hill.carry': wren("You don't have to remember all of it, you know. I'll keep the rest for us.", 'Grandpa will keep the stories for you.', "Wren will keep Tomas's life for him."),
  'hill.late': wren("It's getting late. One more, and then you really do have to sleep.", 'Staying up past bedtime.', 'Visiting hours are nearly over.'),

  // Chapter 3
  'wheel.open': wren("The big wheel. We were both a lot older by then. I don't always tell this part.", 'Years have passed since the good stories.', 'The winter they fell out. Wren was grown up.'),
  'wind.start': wren("It's blowing a gale. Keep your coat shut until it drops.", 'A hint.', 'How to stand next to somebody who is angry.'),
  'watch.start': wren("Grandpa's watch went missing that winter. And Grandpa was sure who'd taken it.", 'He blamed somebody he loved.', 'Tomas blamed Wren.'),
  'watch.took': wren("'I didn't take it. I'd never take anything from you.' It made no difference.", 'Grandpa is ashamed, remembering what the child kept saying.', 'What Wren kept saying when Tomas accused them.'),
  'words.start': wren("People say terrible things when they're frightened. I didn't understand that then.", 'Grandpa is sorry for what he said.', 'Wren understands now what Tomas said.'),
  'words.angry': wren("You're allowed to be angry about it. I was. I was furious.", 'Permission for the child.', 'Wren being honest with him.'),
  'words.held': wren('That one held. Look at that.', 'Sorry is the one that works.', 'One of them said it.'),
  'climb.start': wren("It's a long way up, and I haven't got any jokes for this one.", 'A change of mood.', 'Nothing about this was funny.'),
  'climb.mid': wren("I kept thinking, if I just explained it properly, it would all be fine.", 'Regret.', 'Wren arguing with an illness.'),
  'climb.top': wren("This is where I said it. 'Fine. I won't come back, then.' And I didn't.", 'Grandpa walked out on the child.', 'Wren stopped visiting.'),
  'tumble.1': wren('All that way. I know. I know.', 'Comfort.', 'Comfort.'),
  'tumble.2': wren("It isn't fair, is it?", 'About the climb.', 'About all of it.'),
  'tumble.3': wren("Shout if you want to. I won't mind.", 'Comfort.', 'He used to shout.'),
  'tumble.4': wren("We'll go again when you're ready.", 'Patience.', 'Patience.'),

  // Chapter 4
  'off.open': wren("Hello. It's me. I didn't know if you'd want me to come.", 'Grandpa has come back.', 'Wren has come back.'),
  'back.start': wren("I'm sorry I stayed away so long. I didn't know what to say to you.", 'Grandpa apologises to the child.', 'Wren apologises to Tomas.'),
  'back.left': wren("There's not much left of it, is there? Never mind. We'll use what we've got.", 'About the carnival.', 'About his memory.'),
  'white.stay': wren("When it all goes white, get under a lamp and wait. It passes. It always passes.", 'A hint about the snow.', 'How the two of them sit out a bad spell.'),
  'back.watch': wren("There's the watch, look. It was in the toaster the whole time.", 'The lost watch turns up.', 'Nobody ever took it. It has been in plain sight since Chapter 2.'),
  'ana.name': wren("Did you just call me Ana? No, I'm not... Yes. All right. It's Ana. I'm here.", "The child has called him by Mum's name.", "Tomas thinks Wren is his daughter Ana, Wren's mother. Wren lets him."),
  'ana.song': wren('Mum still sings that waltz when she does the washing up. Badly.', "Grandpa calls her Mum, as you do to her child. So that is who Ana is.", "Ana is Wren's mother, and Tomas's daughter. She is alive and well."),
  'snow.start': wren("You can't see the path any more, but look where the snow's settled. It's still under there.", 'A hint.', 'He is still under there.'),
  'snow.him': wren("Somebody's been rubbed out of this one. You can still see where they were standing, though.", 'About the drawing.', 'About Tomas.'),
  'inside.start': wren("Your coat's on inside out, you daft thing. Never mind. So is mine.", 'Teasing a child who dressed in a hurry.', 'Getting dressed has become hard for him. Wren makes light of it.'),
  'inside.let': wren("Don't hold on so tight. Let go a minute, see what it does.", 'A hint about the coat.', 'How to be with something you can no longer do.'),
  'climb2.start': wren("Last time I left halfway through. I'm not doing that again.", 'A promise to the child.', 'A promise to Tomas.'),
  'climb2.mid': wren("Have a rest. You don't have to talk. I'll just sit here with you.", 'Comfort.', 'What visits are like now.'),
  'climb2.top': wren("How did Grandpa's rule go? If you ever get lost, stay where you are, and then... What came next?", 'He has forgotten his own promise.', 'Wren is hoping Tomas will finish it. He cannot.'),
  'lost.where': wren('Hello? Where have you got to?', 'Grandpa has lost the child.', 'Tomas has gone somewhere Wren cannot follow.'),
  'lost.stay': wren("I can't see you. Don't go running about, just stay where you are!", 'The promise, now in earnest.', 'The promise.'),
  'lost.still': wren("Stay where you are. I'm coming. I'm nearly there.", 'The promise.', 'The promise.'),
  'found.1': wren('There you are.', 'Grandpa has found the child.', 'Wren has found him.'),
  'found.2': wren("I said I'd come, didn't I? Give me your hand.", 'The promise kept.', 'The promise kept, by the one it was made to.'),

  // hill after chapter 4
  'hill.who': wren("You don't remember me, do you?", 'Grandpa was away so long that he is afraid the child has forgotten him.', 'Tomas does not know who Wren is.'),
  'hill.plenty': wren("That's all right. I know who you are. That's plenty to be going on with.", 'Love.', 'Wren will do the remembering.'),

  // Chapter 5
  'home.open': wren("Come on, you. I'll walk you back.", 'Going home.', 'Back to his room.'),
  'home.jump': wren("I love this one. Go on, jump. I've got you.", 'They face the first trick together.', 'He cannot fall any more. Wren has stopped asking whether he remembers.'),
  'home.caught': wren('Got you.', 'Caught.', 'Caught.'),
  'home.horses': wren("I used to think these were real horses. I cried when we couldn't take one home.", 'An odd thing for Grandpa to say.', 'Wren, as a child.'),
  'home.coat': wren('Arms up. Other arm. There. Right way round.', 'Doing up a child\'s coat.', 'Wren helps him to dress.'),
  'home.drum': wren("I've written on this one, so we'll both know.", 'A helpful label.', 'Labels help him.'),
  'home.words': wren('Look, all the good ones are still here.', 'The good memories.', 'What the illness did not get.'),
  'home.new': wren("I did a new one. It's not very good. I'm out of practice.", 'Grandpa draws too?', 'Wren, grown up, drawing them again.'),
  'home.water': wren('Have another look in the water. It always tells the truth.', 'A hint to look down.', 'The truth is in the reflection.'),
  'home.who': wren("There's the two of us. Which one's you, do you think?", 'A riddle.', 'He is the tall one.'),
  'home.tall': wren("You're the tall one. You always were.", 'A joke about the water.', 'He is the grown man. Wren is the child holding his hand.'),
  'home.heights': wren('Are you all right with heights? No, me neither. Hold on to me.', 'It was Grandpa who hated heights.', 'Tomas still does.'),
  'home.view': wren("Look at it all. Somebody must have loved me an awful lot to build this.", 'The voice was never the builder.', 'Thank you.'),
  'last.step': wren('Just one more step. You know this one.', 'The first step again.', 'The first step again.'),

  // Ending
  'end.step': wren('Ha! Gets you every time, that one.', 'The first joke.', 'It still works.'),
  'end.looking': { speaker: 'tomas', text: 'I was looking for somebody.', first: '', second: 'He does not know that he is speaking to them.' },
  'end.little': { speaker: 'tomas', text: 'A little one, with a red balloon.', first: '', second: 'Wren.' },
  'end.falling': { speaker: 'tomas', text: 'I kept falling down.', first: '', second: 'Every retry in the game.' },
  'end.know': wren('I know you did.', '', 'Wren was there for all of them.'),
  'end.find': { speaker: 'tomas', text: 'Did I ever find them?', first: '', second: 'The question the whole game has been asking.' },
  'end.every': wren('Every time.', '', 'The answer.'),
  'end.morning': wren("Morning! I'm Wren.", '', 'He has forgotten again. Wren has come again.'),
  'end.ask': { speaker: 'tomas', text: 'Do you know the one about the carnival?', first: '', second: 'He asks for it every day. The answer is the first line of the game, and only now is it clear who was asking.' },

  'end.yours': wren("I know it by heart. It was yours first.", '', 'He made the stories. Wren keeps them for him.'),
  'end.tell': { speaker: 'tomas', text: 'Would you tell it to me?', first: '', second: 'So this is who was asking, right at the start.' },

  'end.last': wren('Again!', '', 'What Wren used to say, and what he asks for now.'),

  // Said now and then
  'idle.1': wren("Take your time. I've got nowhere to be.", 'Patience with a child.', 'Visiting hours.'),
  'idle.2': wren("It's all right, I'm not going anywhere.", 'Reassurance.', 'Reassurance.'),
  'fall.1': wren('Up you get. No harm done.', 'Encouraging a child.', 'Encouraging Tomas.'),
  'fall.2': wren('You nearly had it that time.', 'Encouraging a child.', 'He nearly had the memory.'),
  'fall.3': wren('Honestly, I would have fallen there too.', 'Kindness.', 'Kindness.'),
  'fall.4': wren("That's all right. Have another go.", 'Encouraging a child.', 'He has lost the thread; Wren waits.'),
  'fall.5': wren("Come on, we're not giving up now.", 'Encouraging a child.', 'Wren is talking to them both.'),
  'fall.6': wren('Ooh. That looked like it hurt.', 'Teasing.', 'Watching him struggle.'),
} satisfies Record<string, Line>;

export type LineId = keyof typeof LINES;
// the story needs these, so they always get read to the end
export const KEEP: ReadonlySet<string> = new Set<LineId>([
  'gap.back', 'draw.build', 'drum.start', 'wheel.top', 'rain', 'all.glove', 'mid.again', 'mid.whale', 'mid.bell', 'duck.fish', 'lake.mirror', 'dim.hat', 'heart.start', 'drum.wrong', 'ball.finds',
  'watch.start', 'watch.took', 'words.start', 'words.angry', 'words.held', 'climb.start', 'climb.mid', 'climb.top',
  'back.start', 'back.left', 'back.watch', 'ana.name', 'ana.song', 'snow.start', 'snow.him', 'inside.start', 'climb2.start', 'climb2.mid', 'climb2.top',
  'lost.where', 'lost.stay', 'lost.still', 'home.horses', 'home.coat', 'home.drum', 'home.new', 'home.who', 'home.tall', 'home.heights', 'home.view',
]);
// fine to cut these short
export const SNAP: ReadonlySet<string> = new Set<LineId>(['step.fall', 'sign.fall', 'light.first', 'home.caught']);
export const FALL_LINES: LineId[] = ['fall.1', 'fall.2', 'fall.3', 'fall.4', 'fall.5', 'fall.6'];
export const TUMBLE_LINES: LineId[] = ['tumble.1', 'tumble.2', 'tumble.3', 'tumble.4'];
export const LATE_FALL_LINES: LineId[] = ['fall.1', 'fall.4', 'fall.2', 'fall.5'];
export const IDLE_LINES: LineId[] = ['idle.1', 'idle.2'];
