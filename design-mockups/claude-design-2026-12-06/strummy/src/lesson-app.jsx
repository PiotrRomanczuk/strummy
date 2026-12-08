// LessonApp — sidebar+topbar shell that switches between LessonList and LessonDetail.
// One stateful wrapper per artboard.

const LessonApp = ({ role = 'teacher', initial = 'list', initialLessonId = 'L-042', width = 1440, height = 1024 }) => {
  const [view, setView] = React.useState(initial); // 'list' | 'detail'
  const [lessonId, setLessonId] = React.useState(initialLessonId);

  const openLesson = (id) => { setLessonId(id); setView('detail'); };
  const backToList = () => setView('list');

  return (
    <div className="app-viewport" style={{
      width, height, display:'flex',
      background:'var(--ivory)', color:'var(--ink)',
      fontSize:13, lineHeight:1.4, overflow:'hidden',
      borderRadius:'var(--radius-lg)',
    }}>
      <SidebarNav active="lessons" />
      <div style={{ flex:1, display:'flex', flexDirection:'column', minWidth:0 }}>
        <TopBar variant={role === 'teacher' ? 'teacher' : role} />
        <div style={{ flex:1, overflow:'hidden', display:'flex', flexDirection:'column' }}>
          {view === 'list'
            ? <LessonList role={role} onOpen={openLesson} onCreate={()=>{}} />
            : <LessonDetail lessonId={lessonId} role={role} onBack={backToList} />
          }
        </div>
      </div>
    </div>
  );
};

const LessonAppMobile = ({ role='teacher', initial='list', initialLessonId='L-042' }) => {
  const [view, setView] = React.useState(initial);
  const [lessonId, setLessonId] = React.useState(initialLessonId);
  return (
    <div style={{
      width:390, height:844, background:'var(--ivory)',
      borderRadius:36, overflow:'hidden', position:'relative',
      border:'1px solid var(--rule)',
    }}>
      {view === 'list'
        ? <LessonListMobile role={role} onOpen={(id)=>{ setLessonId(id); setView('detail'); }} />
        : <LessonDetailMobile lessonId={lessonId} role={role} onBack={()=>setView('list')} />
      }
    </div>
  );
};

Object.assign(window, { LessonApp, LessonAppMobile });
