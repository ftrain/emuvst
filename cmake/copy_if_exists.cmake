# cmake -DDEST=dir -DFILES="a;b" -P copy_if_exists.cmake: copies those of FILES that exist into DEST
file(MAKE_DIRECTORY "${DEST}")
foreach(f ${FILES})
  if(EXISTS "${f}")
    file(COPY "${f}" DESTINATION "${DEST}")
  endif()
endforeach()
